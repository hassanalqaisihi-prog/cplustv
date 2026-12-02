/**
 * لَمّة — المزايا الاجتماعية الموسّعة:
 * إعادة النشر والاقتباس، موجز «لك» الذكي، الاستكشاف والترند، المجتمعات،
 * الملخص اليومي، ولوحة المستخدم مع الإنجازات.
 *
 * كل شيء هنا إضافة مستقلة فوق جداول لَمّة القائمة؛ لا يغيّر أي إجراء سابق.
 */
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  lammaBlocks,
  lammaComments,
  lammaCommunities,
  lammaCommunityMembers,
  lammaCommunityPosts,
  lammaFollows,
  lammaLikes,
  lammaNotifications,
  lammaPostImages,
  lammaPosts,
  lammaReposts,
  lammaUsers,
} from "../drizzle/schema";
import {
  LAMMA_COMMUNITY_CATEGORIES,
  computeAchievements,
  computeLevel,
  computeTrendingTags,
  feedReason,
  parseInterests,
  scoreFeedPost,
  slugifyCommunity,
  textMatchesInterests,
  type FeedReason,
  type FeedSignals,
} from "../shared/lammaSocial";
import { router } from "./_core/trpc";
import { inChunks } from "./dbCompat";
import { getDb } from "./db";
import { getLammaUser, lammaAuthedProcedure, lammaPublicProcedure, sendMentions, type LammaReq } from "./lamma";

async function db() {
  const d = await getDb();
  if (!d) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "قاعدة البيانات غير متاحة" });
  return d;
}
type Db = Awaited<ReturnType<typeof db>>;

const USER_SHAPE = {
  id: lammaUsers.id,
  username: lammaUsers.username,
  displayName: lammaUsers.displayName,
  avatarUrl: lammaUsers.avatarUrl,
  coverImage: lammaUsers.coverImage,
  verified: lammaUsers.verified,
};

const imageUrlField = z
  .string()
  .max(1024)
  .refine(v => v.startsWith("http") || v.startsWith("/media/"), { message: "رابط الصورة غير صالح" })
  .nullish();

/** محدِّد معدل بسيط في الذاكرة لعمليات الإنشاء (لكل مستخدم). */
const writeAttempts = new Map<string, { count: number; windowStart: number }>();
function allowWrite(key: string, max: number, windowMs: number): boolean {
  if (process.env.CPLUS_RATE_LIMIT_BYPASS === "1") return true;
  const now = Date.now();
  const entry = writeAttempts.get(key);
  if (!entry || now - entry.windowStart >= windowMs) {
    writeAttempts.set(key, { count: 1, windowStart: now });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}

function toCount(rows: { count: unknown }[]): number {
  return Number(rows[0]?.count ?? 0) || 0;
}

/** معرّفات من حظرهم المشاهد أو حظروه. */
async function blockedIdsFor(d: Db, viewerId: number | null): Promise<Set<number>> {
  if (!viewerId) return new Set();
  const rows = await d
    .select({ blockerId: lammaBlocks.blockerId, blockedUserId: lammaBlocks.blockedUserId })
    .from(lammaBlocks)
    .where(or(eq(lammaBlocks.blockerId, viewerId), eq(lammaBlocks.blockedUserId, viewerId)));
  return new Set(rows.map(r => (r.blockerId === viewerId ? r.blockedUserId : r.blockerId)));
}

async function followingIdsFor(d: Db, viewerId: number | null): Promise<Set<number>> {
  if (!viewerId) return new Set();
  const rows = await d
    .select({ followingId: lammaFollows.followingId })
    .from(lammaFollows)
    .where(eq(lammaFollows.followerId, viewerId));
  return new Set(rows.map(r => r.followingId));
}

async function repostCountsFor(d: Db, postIds: number[]): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  if (postIds.length === 0) return out;
  const rows = await inChunks(postIds, part =>
    d
      .select({ postId: lammaReposts.postId, count: sql<number>`count(*)` })
      .from(lammaReposts)
      .where(inArray(lammaReposts.postId, part))
      .groupBy(lammaReposts.postId),
  );
  for (const row of rows) out.set(row.postId, Number(row.count) || 0);
  return out;
}

type CommunityRef = { id: number; slug: string; name: string };

async function communityRefsFor(d: Db, postIds: number[]): Promise<Map<number, CommunityRef>> {
  const out = new Map<number, CommunityRef>();
  if (postIds.length === 0) return out;
  const rows = await inChunks(postIds, part =>
    d
      .select({
        postId: lammaCommunityPosts.postId,
        id: lammaCommunities.id,
        slug: lammaCommunities.slug,
        name: lammaCommunities.name,
      })
      .from(lammaCommunityPosts)
      .innerJoin(lammaCommunities, eq(lammaCommunityPosts.communityId, lammaCommunities.id))
      .where(inArray(lammaCommunityPosts.postId, part)),
  );
  for (const row of rows) out.set(row.postId, { id: row.id, slug: row.slug, name: row.name });
  return out;
}

async function joinedCommunityIdsFor(d: Db, viewerId: number | null): Promise<Set<number>> {
  if (!viewerId) return new Set();
  const rows = await d
    .select({ communityId: lammaCommunityMembers.communityId })
    .from(lammaCommunityMembers)
    .where(eq(lammaCommunityMembers.userId, viewerId));
  return new Set(rows.map(r => r.communityId));
}

/** أحدث المنشورات المرئية (غير مؤرشفة، أصحابها غير محظورين إدارياً) ضمن نافذة زمنية اختيارية. */
async function recentVisiblePosts(d: Db, opts: { limit: number; since?: Date }) {
  return d
    .select({ post: lammaPosts, user: USER_SHAPE })
    .from(lammaPosts)
    .innerJoin(lammaUsers, eq(lammaPosts.userId, lammaUsers.id))
    .where(
      and(
        eq(lammaUsers.isBanned, false),
        eq(lammaPosts.isArchived, false),
        opts.since ? gte(lammaPosts.createdAt, opts.since) : undefined,
      ),
    )
    .orderBy(desc(lammaPosts.id))
    .limit(opts.limit);
}

function engagementOf(post: { likesCount: number; commentsCount: number }, reposts: number): number {
  return post.likesCount * 2 + post.commentsCount * 3 + reposts * 4;
}

async function notifySocial(
  d: Db,
  userId: number,
  actorId: number,
  postId: number,
  text: string,
  postOwnerUsername: string,
) {
  if (userId === actorId) return;
  // نوع «mention» موجود مسبقاً في قاعدة البيانات؛ النص المخصّص يُعرض من metadata.text.
  await d
    .insert(lammaNotifications)
    .values({ userId, actorId, type: "mention", text, postId, commentId: null, metadata: { text, postOwnerUsername } })
    .catch(err => console.error("Lamma social notification error:", err));
}

async function getVisiblePost(d: Db, postId: number) {
  const rows = await d
    .select({ post: lammaPosts, user: USER_SHAPE })
    .from(lammaPosts)
    .innerJoin(lammaUsers, eq(lammaPosts.userId, lammaUsers.id))
    .where(and(eq(lammaPosts.id, postId), eq(lammaPosts.isArchived, false), eq(lammaUsers.isBanned, false)))
    .limit(1);
  return rows[0] ?? null;
}

const RANGE_MS = { day: 24 * 3_600_000, week: 7 * 24 * 3_600_000, month: 30 * 24 * 3_600_000 } as const;

export const lammaSocialRouter = router({
  // ---------------------------------------------------------------
  // إعادة النشر والاقتباس
  // ---------------------------------------------------------------
  reposts: router({
    toggle: lammaAuthedProcedure.input(z.object({ postId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const d = await db();
      const target = await getVisiblePost(d, input.postId);
      if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "المنشور غير موجود" });
      if (target.post.userId === ctx.lammaUser.id) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكنك إعادة نشر منشورك" });
      }
      const blocked = await blockedIdsFor(d, ctx.lammaUser.id);
      if (blocked.has(target.post.userId)) throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكن إعادة نشر هذا المنشور" });

      const existing = await d
        .select({ id: lammaReposts.id })
        .from(lammaReposts)
        .where(and(eq(lammaReposts.userId, ctx.lammaUser.id), eq(lammaReposts.postId, input.postId)))
        .limit(1);
      if (existing.length > 0) {
        await d.delete(lammaReposts).where(eq(lammaReposts.id, existing[0].id));
        return { reposted: false };
      }
      if (!allowWrite(`repost:${ctx.lammaUser.id}`, 40, 10 * 60_000)) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "عمليات كثيرة، انتظر قليلاً ثم حاول مجدداً" });
      }
      await d.insert(lammaReposts).values({ userId: ctx.lammaUser.id, postId: input.postId, quoteText: null });
      await notifySocial(d, target.post.userId, ctx.lammaUser.id, input.postId, "أعاد نشر منشورك", target.user.username);
      return { reposted: true };
    }),

    quote: lammaAuthedProcedure
      .input(z.object({ postId: z.number().int().positive(), text: z.string().trim().min(1, "اكتب تعليقك على الاقتباس").max(500) }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const target = await getVisiblePost(d, input.postId);
        if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "المنشور غير موجود" });
        if (target.post.userId === ctx.lammaUser.id) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكنك اقتباس منشورك" });
        }
        const blocked = await blockedIdsFor(d, ctx.lammaUser.id);
        if (blocked.has(target.post.userId)) throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكن اقتباس هذا المنشور" });
        if (!allowWrite(`quote:${ctx.lammaUser.id}`, 20, 10 * 60_000)) {
          throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "عمليات كثيرة، انتظر قليلاً ثم حاول مجدداً" });
        }
        const existing = await d
          .select({ id: lammaReposts.id })
          .from(lammaReposts)
          .where(and(eq(lammaReposts.userId, ctx.lammaUser.id), eq(lammaReposts.postId, input.postId)))
          .limit(1);
        if (existing.length > 0) {
          await d.update(lammaReposts).set({ quoteText: input.text }).where(eq(lammaReposts.id, existing[0].id));
        } else {
          await d.insert(lammaReposts).values({ userId: ctx.lammaUser.id, postId: input.postId, quoteText: input.text });
        }
        await notifySocial(d, target.post.userId, ctx.lammaUser.id, input.postId, "اقتبس منشورك", target.user.username);
        return { reposted: true, quoted: true };
      }),

    /** حالة وعدّادات إعادة النشر لمجموعة منشورات. */
    state: lammaPublicProcedure
      .input(z.object({ postIds: z.array(z.number().int().positive()).max(100) }))
      .query(async ({ ctx, input }) => {
        const counts: Record<number, number> = {};
        if (input.postIds.length === 0) return { counts, repostedIds: [] as number[] };
        const d = await db();
        const viewer = await getLammaUser(ctx.req as unknown as LammaReq);
        const countMap = await repostCountsFor(d, input.postIds);
        for (const id of input.postIds) counts[id] = countMap.get(id) ?? 0;
        let repostedIds: number[] = [];
        if (viewer) {
          const mine = await d
            .select({ postId: lammaReposts.postId })
            .from(lammaReposts)
            .where(and(eq(lammaReposts.userId, viewer.id), inArray(lammaReposts.postId, input.postIds)));
          repostedIds = mine.map(r => r.postId);
        }
        return { counts, repostedIds };
      }),

    /** الاقتباسات المكتوبة على منشور. */
    quotes: lammaPublicProcedure.input(z.object({ postId: z.number().int().positive() })).query(async ({ ctx, input }) => {
      const d = await db();
      const viewer = await getLammaUser(ctx.req as unknown as LammaReq);
      const blocked = await blockedIdsFor(d, viewer?.id ?? null);
      const rows = await d
        .select({ repost: lammaReposts, user: USER_SHAPE })
        .from(lammaReposts)
        .innerJoin(lammaUsers, eq(lammaReposts.userId, lammaUsers.id))
        .where(and(eq(lammaReposts.postId, input.postId), eq(lammaUsers.isBanned, false)))
        .orderBy(desc(lammaReposts.id))
        .limit(60);
      return {
        quotes: rows
          .filter(r => r.repost.quoteText && !blocked.has(r.user.id))
          .slice(0, 30)
          .map(r => ({ id: r.repost.id, text: r.repost.quoteText as string, createdAt: r.repost.createdAt, user: r.user })),
      };
    }),

    /** ما أعاد المستخدم نشره (للملف الشخصي واللوحة). */
    byUser: lammaPublicProcedure
      .input(z.object({ userId: z.number().int().positive(), limit: z.number().int().min(1).max(40).default(20) }))
      .query(async ({ ctx, input }) => {
        const d = await db();
        const viewer = await getLammaUser(ctx.req as unknown as LammaReq);
        const blocked = await blockedIdsFor(d, viewer?.id ?? null);
        if (blocked.has(input.userId)) return { items: [] };
        const rows = await d
          .select({ repost: lammaReposts, post: lammaPosts, user: USER_SHAPE })
          .from(lammaReposts)
          .innerJoin(lammaPosts, eq(lammaReposts.postId, lammaPosts.id))
          .innerJoin(lammaUsers, eq(lammaPosts.userId, lammaUsers.id))
          .where(and(eq(lammaReposts.userId, input.userId), eq(lammaPosts.isArchived, false), eq(lammaUsers.isBanned, false)))
          .orderBy(desc(lammaReposts.id))
          .limit(input.limit);
        return {
          items: rows
            .filter(r => !blocked.has(r.user.id))
            .map(r => ({ post: r.post, user: r.user, quoteText: r.repost.quoteText, repostedAt: r.repost.createdAt })),
        };
      }),
  }),

  // ---------------------------------------------------------------
  // الموجز الذكي
  // ---------------------------------------------------------------
  feed: router({
    /**
     * mode=foryou: ترتيب بالتفاعل + التناقص الزمني + إشارات المتابعة/المجتمعات/الاهتمامات.
     * mode=following: منشورات من تتابعهم وما أعادوا نشره، بالأحدث.
     * يعيد مع كل منشور «سبب» ظهوره ليبقى التحكم بيد المستخدم.
     */
    list: lammaPublicProcedure
      .input(
        z
          .object({
            mode: z.enum(["foryou", "following"]).default("foryou"),
            limit: z.number().int().min(1).max(40).default(20),
            /** يعطّل إشارة الاهتمامات عند رغبة المستخدم. */
            useInterests: z.boolean().default(true),
          })
          .optional(),
      )
      .query(async ({ ctx, input }) => {
        const mode = input?.mode ?? "foryou";
        const limit = input?.limit ?? 20;
        const useInterests = input?.useInterests ?? true;
        const d = await db();
        const viewer = await getLammaUser(ctx.req as unknown as LammaReq);
        const viewerId = viewer?.id ?? null;

        const [candidatesRaw, blocked, following, joined] = await Promise.all([
          // D1 يقبل 100 معامل كحد أقصى في الاستعلام؛ نكتفي بأحدث 90 منشوراً مرشّحاً.
          recentVisiblePosts(d, { limit: 90 }),
          blockedIdsFor(d, viewerId),
          followingIdsFor(d, viewerId),
          joinedCommunityIdsFor(d, viewerId),
        ]);
        const candidates = candidatesRaw.filter(r => !blocked.has(r.user.id));
        const ids = candidates.map(r => r.post.id);

        let interests: string[] = [];
        if (viewerId && useInterests) {
          const me = await d.select({ interests: lammaUsers.interests }).from(lammaUsers).where(eq(lammaUsers.id, viewerId)).limit(1);
          interests = parseInterests(me[0]?.interests);
        }

        const [repostCounts, communityRefs] = await Promise.all([repostCountsFor(d, ids), communityRefsFor(d, ids)]);

        // إعادات النشر من المتابَعين ضمن المنشورات المرشّحة
        const repostedBy = new Map<number, { username: string; displayName: string; quoteText: string | null }>();
        if (following.size > 0 && ids.length > 0) {
          // نجلب إعادات النشر على المنشورات المرشّحة ثم نرشّح المتابَعين في الذاكرة (حد معاملات D1).
          const rows = await d
            .select({
              postId: lammaReposts.postId,
              userId: lammaReposts.userId,
              quoteText: lammaReposts.quoteText,
              username: lammaUsers.username,
              displayName: lammaUsers.displayName,
            })
            .from(lammaReposts)
            .innerJoin(lammaUsers, eq(lammaReposts.userId, lammaUsers.id))
            .where(inArray(lammaReposts.postId, ids))
            .orderBy(desc(lammaReposts.id));
          for (const row of rows) {
            if (following.has(row.userId) && !repostedBy.has(row.postId)) {
              repostedBy.set(row.postId, { username: row.username, displayName: row.displayName, quoteText: row.quoteText });
            }
          }
        }

        const now = Date.now();
        const scored = candidates.map(r => {
          const community = communityRefs.get(r.post.id) ?? null;
          const reposter = repostedBy.get(r.post.id) ?? null;
          const signals: FeedSignals = {
            likesCount: r.post.likesCount,
            commentsCount: r.post.commentsCount,
            repostsCount: repostCounts.get(r.post.id) ?? 0,
            createdAt: r.post.createdAt,
            authorFollowed: following.has(r.user.id) || reposter !== null,
            inJoinedCommunity: community !== null && joined.has(community.id),
            matchesInterest: textMatchesInterests(r.post.text, interests),
          };
          const reason: FeedReason = feedReason(signals);
          return {
            post: r.post,
            user: r.user,
            reason,
            repostedBy: reposter,
            community: community ? { slug: community.slug, name: community.name } : null,
            repostsCount: signals.repostsCount,
            isOwn: viewerId !== null && r.user.id === viewerId,
            score: scoreFeedPost(signals, now),
            followed: signals.authorFollowed,
          };
        });

        const ordered =
          mode === "following"
            ? scored.filter(s => s.followed || s.isOwn)
            : scored.slice().sort((a, b) => b.score - a.score || b.post.id - a.post.id);

        return {
          items: ordered.slice(0, limit).map(({ score: _score, followed: _followed, isOwn: _isOwn, ...rest }) => rest),
          personalized: viewerId !== null,
          interests,
        };
      }),
  }),

  // ---------------------------------------------------------------
  // الاستكشاف والترند والملخص اليومي
  // ---------------------------------------------------------------
  explore: router({
    trending: lammaPublicProcedure
      .input(z.object({ range: z.enum(["day", "week", "month"]).default("week") }).optional())
      .query(async ({ ctx, input }) => {
        const range = input?.range ?? "week";
        const d = await db();
        const viewer = await getLammaUser(ctx.req as unknown as LammaReq);
        const blocked = await blockedIdsFor(d, viewer?.id ?? null);
        const rows = (await recentVisiblePosts(d, { limit: 600, since: new Date(Date.now() - RANGE_MS[range]) })).filter(
          r => !blocked.has(r.user.id),
        );
        const repostCounts = await repostCountsFor(d, rows.map(r => r.post.id));
        const tags = computeTrendingTags(rows.map(r => r.post), 12);
        const topPosts = rows
          .map(r => ({ row: r, reposts: repostCounts.get(r.post.id) ?? 0 }))
          .map(x => ({ ...x, engagement: engagementOf(x.row.post, x.reposts) }))
          .filter(x => x.engagement > 0)
          .sort((a, b) => b.engagement - a.engagement || b.row.post.id - a.row.post.id)
          .slice(0, 10)
          .map(x => ({ post: x.row.post, user: x.row.user, repostsCount: x.reposts }));
        return { range, tags, topPosts, sampleSize: rows.length };
      }),

    suggestedUsers: lammaPublicProcedure
      .input(z.object({ limit: z.number().int().min(1).max(30).default(12) }).optional())
      .query(async ({ ctx, input }) => {
        const limit = input?.limit ?? 12;
        const d = await db();
        const viewer = await getLammaUser(ctx.req as unknown as LammaReq);
        const viewerId = viewer?.id ?? null;
        const [blocked, following] = await Promise.all([blockedIdsFor(d, viewerId), followingIdsFor(d, viewerId)]);

        // الأكثر متابعةً
        const popular = await d
          .select({ userId: lammaFollows.followingId, count: sql<number>`count(*)` })
          .from(lammaFollows)
          .groupBy(lammaFollows.followingId)
          .orderBy(desc(sql`count(*)`))
          .limit(80);
        const followers = new Map<number, number>(popular.map(r => [r.userId, Number(r.count) || 0] as [number, number]));

        // من يتابعهم مَن أتابعهم (معارف مشتركة)
        const mutuals = new Map<number, number>();
        const followingList = Array.from(following);
        if (followingList.length > 0) {
          const rows = await d
            .select({ userId: lammaFollows.followingId })
            .from(lammaFollows)
            .where(inArray(lammaFollows.followerId, followingList.slice(0, 90)))
            .limit(2000);
          for (const row of rows) mutuals.set(row.userId, (mutuals.get(row.userId) ?? 0) + 1);
        }

        // أعضاء جدد لملء القائمة في شبكة ناشئة
        const newest = await d
          .select({ id: lammaUsers.id })
          .from(lammaUsers)
          .where(eq(lammaUsers.isBanned, false))
          .orderBy(desc(lammaUsers.id))
          .limit(30);

        const candidateIds = new Set<number>([...Array.from(followers.keys()), ...Array.from(mutuals.keys()), ...newest.map(r => r.id)]);
        const usable = Array.from(candidateIds).filter(id => id !== viewerId && !following.has(id) && !blocked.has(id));
        if (usable.length === 0) return { users: [] };

        const ranked = usable
          .map(id => ({ id, mutual: mutuals.get(id) ?? 0, followers: followers.get(id) ?? 0 }))
          .map(x => ({ ...x, score: x.mutual * 3 + Math.log2(1 + x.followers) }))
          .sort((a, b) => b.score - a.score || b.id - a.id)
          .slice(0, limit * 2);

        const users = await d
          .select({ ...USER_SHAPE, bio: lammaUsers.bio })
          .from(lammaUsers)
          .where(and(inArray(lammaUsers.id, ranked.map(r => r.id)), eq(lammaUsers.isBanned, false)));
        const byId = new Map(users.map(u => [u.id, u] as const));
        return {
          users: ranked
            .filter(r => byId.has(r.id))
            .slice(0, limit)
            .map(r => ({ ...byId.get(r.id)!, followersCount: r.followers, mutualCount: r.mutual })),
        };
      }),

    /** ملخص آخر 24 ساعة: أبرز المنشورات والوسوم وحركة المجتمع. */
    digest: lammaPublicProcedure.query(async ({ ctx }) => {
      const d = await db();
      const viewer = await getLammaUser(ctx.req as unknown as LammaReq);
      const blocked = await blockedIdsFor(d, viewer?.id ?? null);
      const since = new Date(Date.now() - RANGE_MS.day);
      const rows = (await recentVisiblePosts(d, { limit: 400, since })).filter(r => !blocked.has(r.user.id));
      const ids = rows.map(r => r.post.id);
      const [repostCounts, communityRefs, newMembers] = await Promise.all([
        repostCountsFor(d, ids),
        communityRefsFor(d, ids),
        d.select({ count: sql<number>`count(*)` }).from(lammaUsers).where(and(gte(lammaUsers.createdAt, since), eq(lammaUsers.isBanned, false))),
      ]);
      const highlights = rows
        .map(r => ({ row: r, reposts: repostCounts.get(r.post.id) ?? 0 }))
        .map(x => ({ ...x, engagement: engagementOf(x.row.post, x.reposts) }))
        .sort((a, b) => b.engagement - a.engagement || b.row.post.id - a.row.post.id)
        .slice(0, 5)
        .map(x => ({ post: x.row.post, user: x.row.user, repostsCount: x.reposts }));

      const communityActivity = new Map<number, { slug: string; name: string; posts: number }>();
      for (const [, ref] of Array.from(communityRefs.entries())) {
        const entry = communityActivity.get(ref.id) ?? { slug: ref.slug, name: ref.name, posts: 0 };
        entry.posts += 1;
        communityActivity.set(ref.id, entry);
      }

      return {
        since,
        postsCount: rows.length,
        activeAuthors: new Set(rows.map(r => r.user.id)).size,
        newMembers: toCount(newMembers),
        interactions: rows.reduce((sum, r) => sum + r.post.likesCount + r.post.commentsCount, 0),
        tags: computeTrendingTags(rows.map(r => r.post), 6),
        highlights,
        activeCommunities: Array.from(communityActivity.values()).sort((a, b) => b.posts - a.posts).slice(0, 4),
      };
    }),
  }),

  // ---------------------------------------------------------------
  // المجتمعات
  // ---------------------------------------------------------------
  communities: router({
    list: lammaPublicProcedure
      .input(
        z
          .object({
            category: z.enum(LAMMA_COMMUNITY_CATEGORIES).nullish(),
            q: z.string().trim().max(60).nullish(),
            mine: z.boolean().optional(),
          })
          .optional(),
      )
      .query(async ({ ctx, input }) => {
        const d = await db();
        const viewer = await getLammaUser(ctx.req as unknown as LammaReq);
        const joined = await joinedCommunityIdsFor(d, viewer?.id ?? null);
        if (input?.mine && joined.size === 0) return { communities: [] };
        const term = input?.q ? `%${input.q}%` : null;
        const rows = await d
          .select()
          .from(lammaCommunities)
          .where(
            and(
              input?.category ? eq(lammaCommunities.category, input.category) : undefined,
              term ? or(sql`${lammaCommunities.name} LIKE ${term}`, sql`${lammaCommunities.description} LIKE ${term}`) : undefined,
              input?.mine ? inArray(lammaCommunities.id, Array.from(joined)) : undefined,
            ),
          )
          .orderBy(desc(lammaCommunities.membersCount), desc(lammaCommunities.id))
          .limit(100);
        return {
          communities: rows.map(c => ({
            id: c.id,
            slug: c.slug,
            name: c.name,
            description: c.description,
            category: c.category,
            coverImage: c.coverImage,
            membersCount: c.membersCount,
            postsCount: c.postsCount,
            joined: joined.has(c.id),
            isOwner: viewer !== null && c.ownerId === viewer.id,
          })),
        };
      }),

    get: lammaPublicProcedure.input(z.object({ slug: z.string().min(1).max(60) })).query(async ({ ctx, input }) => {
      const d = await db();
      const viewer = await getLammaUser(ctx.req as unknown as LammaReq);
      const community = (await d.select().from(lammaCommunities).where(eq(lammaCommunities.slug, input.slug)).limit(1))[0];
      if (!community) throw new TRPCError({ code: "NOT_FOUND", message: "المجتمع غير موجود" });
      const [owner, membership, memberRows, postRows, recentMembers] = await Promise.all([
        d.select(USER_SHAPE).from(lammaUsers).where(eq(lammaUsers.id, community.ownerId)).limit(1),
        viewer
          ? d
              .select({ role: lammaCommunityMembers.role })
              .from(lammaCommunityMembers)
              .where(and(eq(lammaCommunityMembers.communityId, community.id), eq(lammaCommunityMembers.userId, viewer.id)))
              .limit(1)
          : Promise.resolve([] as { role: "owner" | "member" }[]),
        d.select({ count: sql<number>`count(*)` }).from(lammaCommunityMembers).where(eq(lammaCommunityMembers.communityId, community.id)),
        d
          .select({ count: sql<number>`count(*)` })
          .from(lammaCommunityPosts)
          .innerJoin(lammaPosts, eq(lammaCommunityPosts.postId, lammaPosts.id))
          .where(and(eq(lammaCommunityPosts.communityId, community.id), eq(lammaPosts.isArchived, false))),
        d
          .select(USER_SHAPE)
          .from(lammaCommunityMembers)
          .innerJoin(lammaUsers, eq(lammaCommunityMembers.userId, lammaUsers.id))
          .where(and(eq(lammaCommunityMembers.communityId, community.id), eq(lammaUsers.isBanned, false)))
          .orderBy(desc(lammaCommunityMembers.id))
          .limit(12),
      ]);
      return {
        community: {
          id: community.id,
          slug: community.slug,
          name: community.name,
          description: community.description,
          category: community.category,
          coverImage: community.coverImage,
          createdAt: community.createdAt,
          membersCount: toCount(memberRows),
          postsCount: toCount(postRows),
        },
        owner: owner[0] ?? null,
        joined: membership.length > 0,
        role: membership[0]?.role ?? null,
        recentMembers,
      };
    }),

    create: lammaAuthedProcedure
      .input(
        z.object({
          name: z.string().trim().min(3, "اسم المجتمع 3 أحرف على الأقل").max(60),
          description: z.string().trim().max(500).nullish(),
          category: z.enum(LAMMA_COMMUNITY_CATEGORIES),
          slug: z
            .string()
            .trim()
            .max(40)
            .regex(/^[a-zA-Z0-9-]*$/, "الرابط بالإنجليزية والأرقام والشرطة فقط")
            .nullish(),
          coverImage: imageUrlField,
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        if (!allowWrite(`community:${ctx.lammaUser.id}`, 3, 60 * 60_000)) {
          throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "أنشأت مجتمعات كثيرة مؤخراً، حاول لاحقاً" });
        }
        const owned = await d.select({ count: sql<number>`count(*)` }).from(lammaCommunities).where(eq(lammaCommunities.ownerId, ctx.lammaUser.id));
        if (toCount(owned) >= 5) {
          throw new TRPCError({ code: "FORBIDDEN", message: "الحد الأقصى 5 مجتمعات لكل حساب" });
        }
        const sameName = await d.select({ id: lammaCommunities.id }).from(lammaCommunities).where(eq(lammaCommunities.name, input.name)).limit(1);
        if (sameName.length > 0) throw new TRPCError({ code: "CONFLICT", message: "يوجد مجتمع بهذا الاسم" });

        let slug = slugifyCommunity(input.slug || input.name);
        if (slug.length < 3) slug = `c-${Math.random().toString(36).slice(2, 10)}`;
        const taken = await d.select({ id: lammaCommunities.id }).from(lammaCommunities).where(eq(lammaCommunities.slug, slug)).limit(1);
        if (taken.length > 0) {
          if (input.slug) throw new TRPCError({ code: "CONFLICT", message: "هذا الرابط مستخدم، اختر غيره" });
          slug = `${slug.slice(0, 32)}-${Math.random().toString(36).slice(2, 7)}`;
        }

        const [created] = await d
          .insert(lammaCommunities)
          .values({
            slug,
            name: input.name,
            description: input.description || null,
            category: input.category,
            coverImage: input.coverImage ?? null,
            ownerId: ctx.lammaUser.id,
            membersCount: 1,
            postsCount: 0,
          })
          .returning({ id: lammaCommunities.id });
        await d.insert(lammaCommunityMembers).values({ communityId: created.id, userId: ctx.lammaUser.id, role: "owner" });
        return { id: created.id, slug };
      }),

    update: lammaAuthedProcedure
      .input(
        z.object({
          communityId: z.number().int().positive(),
          name: z.string().trim().min(3).max(60).optional(),
          description: z.string().trim().max(500).nullish(),
          category: z.enum(LAMMA_COMMUNITY_CATEGORIES).optional(),
          coverImage: imageUrlField,
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const community = (await d.select().from(lammaCommunities).where(eq(lammaCommunities.id, input.communityId)).limit(1))[0];
        if (!community) throw new TRPCError({ code: "NOT_FOUND", message: "المجتمع غير موجود" });
        if (community.ownerId !== ctx.lammaUser.id) throw new TRPCError({ code: "FORBIDDEN", message: "التعديل لمالك المجتمع فقط" });
        await d
          .update(lammaCommunities)
          .set({
            name: input.name ?? community.name,
            description: input.description === undefined ? community.description : input.description || null,
            category: input.category ?? community.category,
            coverImage: input.coverImage === undefined ? community.coverImage : input.coverImage,
          })
          .where(eq(lammaCommunities.id, community.id));
        return { success: true };
      }),

    toggleMembership: lammaAuthedProcedure.input(z.object({ communityId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const d = await db();
      const community = (await d.select().from(lammaCommunities).where(eq(lammaCommunities.id, input.communityId)).limit(1))[0];
      if (!community) throw new TRPCError({ code: "NOT_FOUND", message: "المجتمع غير موجود" });
      const existing = await d
        .select({ id: lammaCommunityMembers.id, role: lammaCommunityMembers.role })
        .from(lammaCommunityMembers)
        .where(and(eq(lammaCommunityMembers.communityId, community.id), eq(lammaCommunityMembers.userId, ctx.lammaUser.id)))
        .limit(1);
      if (existing.length > 0) {
        if (existing[0].role === "owner") throw new TRPCError({ code: "BAD_REQUEST", message: "مالك المجتمع لا يستطيع مغادرته" });
        await d.delete(lammaCommunityMembers).where(eq(lammaCommunityMembers.id, existing[0].id));
        await d.update(lammaCommunities).set({ membersCount: sql`MAX(membersCount - 1, 0)` }).where(eq(lammaCommunities.id, community.id));
        return { joined: false };
      }
      await d.insert(lammaCommunityMembers).values({ communityId: community.id, userId: ctx.lammaUser.id, role: "member" });
      await d.update(lammaCommunities).set({ membersCount: sql`membersCount + 1` }).where(eq(lammaCommunities.id, community.id));
      return { joined: true };
    }),

    posts: lammaPublicProcedure
      .input(z.object({ slug: z.string().min(1).max(60), cursor: z.number().nullish(), limit: z.number().int().min(1).max(40).default(15) }))
      .query(async ({ ctx, input }) => {
        const d = await db();
        const viewer = await getLammaUser(ctx.req as unknown as LammaReq);
        const community = (await d.select({ id: lammaCommunities.id }).from(lammaCommunities).where(eq(lammaCommunities.slug, input.slug)).limit(1))[0];
        if (!community) throw new TRPCError({ code: "NOT_FOUND", message: "المجتمع غير موجود" });
        const blocked = await blockedIdsFor(d, viewer?.id ?? null);
        const rows = await d
          .select({ post: lammaPosts, user: USER_SHAPE })
          .from(lammaCommunityPosts)
          .innerJoin(lammaPosts, eq(lammaCommunityPosts.postId, lammaPosts.id))
          .innerJoin(lammaUsers, eq(lammaPosts.userId, lammaUsers.id))
          .where(
            and(
              eq(lammaCommunityPosts.communityId, community.id),
              eq(lammaPosts.isArchived, false),
              eq(lammaUsers.isBanned, false),
              input.cursor ? sql`${lammaPosts.id} < ${input.cursor}` : undefined,
            ),
          )
          .orderBy(desc(lammaPosts.id))
          .limit(input.limit + 1);
        const nextCursor = rows.length > input.limit ? rows[input.limit - 1].post.id : null;
        return {
          items: rows.slice(0, input.limit).filter(r => !blocked.has(r.user.id)),
          nextCursor,
        };
      }),

    createPost: lammaAuthedProcedure
      .input(
        z.object({
          communityId: z.number().int().positive(),
          text: z.string().trim().min(1).max(3000).nullish(),
          imageUrl: imageUrlField,
        }),
      )
      .mutation(async ({ ctx, input }) => {
        if (!input.text && !input.imageUrl) throw new TRPCError({ code: "BAD_REQUEST", message: "المنشور يحتاج نصًا أو صورة" });
        const d = await db();
        const membership = await d
          .select({ id: lammaCommunityMembers.id })
          .from(lammaCommunityMembers)
          .where(and(eq(lammaCommunityMembers.communityId, input.communityId), eq(lammaCommunityMembers.userId, ctx.lammaUser.id)))
          .limit(1);
        if (membership.length === 0) throw new TRPCError({ code: "FORBIDDEN", message: "انضم إلى المجتمع أولاً لتنشر فيه" });
        if (!allowWrite(`cpost:${ctx.lammaUser.id}`, 15, 10 * 60_000)) {
          throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "نشرت كثيراً خلال وقت قصير، انتظر قليلاً" });
        }
        const [created] = await d
          .insert(lammaPosts)
          .values({ userId: ctx.lammaUser.id, text: input.text ?? null, imageUrl: input.imageUrl ?? null, backgroundImage: null, isArchived: false, isPinned: false })
          .returning({ id: lammaPosts.id });
        await d.insert(lammaCommunityPosts).values({ communityId: input.communityId, postId: created.id });
        await d.update(lammaCommunities).set({ postsCount: sql`postsCount + 1` }).where(eq(lammaCommunities.id, input.communityId));
        if (input.text) await sendMentions(input.text, created.id, ctx.lammaUser.id);
        return { postId: created.id };
      }),
  }),

  // ---------------------------------------------------------------
  // المنشور متعدد الصور: صور إضافية بعد صورة الغلاف
  // ---------------------------------------------------------------
  media: router({
    attach: lammaAuthedProcedure
      .input(
        z.object({
          postId: z.number().int().positive(),
          urls: z
            .array(z.string().max(1024).refine(v => v.startsWith("http") || v.startsWith("/media/"), { message: "رابط الصورة غير صالح" }))
            .min(1)
            .max(9),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const post = (await d.select({ id: lammaPosts.id, userId: lammaPosts.userId, imageUrl: lammaPosts.imageUrl }).from(lammaPosts).where(eq(lammaPosts.id, input.postId)).limit(1))[0];
        if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "المنشور غير موجود" });
        if (post.userId !== ctx.lammaUser.id) throw new TRPCError({ code: "FORBIDDEN", message: "لا تملك هذا المنشور" });
        if (!post.imageUrl) throw new TRPCError({ code: "BAD_REQUEST", message: "أضف صورة أساسية للمنشور أولاً" });
        const existing = await d.select({ count: sql<number>`count(*)` }).from(lammaPostImages).where(eq(lammaPostImages.postId, post.id));
        const already = toCount(existing);
        if (already + input.urls.length > 9) throw new TRPCError({ code: "BAD_REQUEST", message: "الحد الأقصى 10 صور للمنشور" });
        await d.insert(lammaPostImages).values(input.urls.map((url, index) => ({ postId: post.id, url, position: already + index })));
        return { success: true, total: already + input.urls.length + 1 };
      }),

    forPosts: lammaPublicProcedure
      .input(z.object({ postIds: z.array(z.number().int().positive()).max(100) }))
      .query(async ({ input }) => {
        const images: Record<number, string[]> = {};
        if (input.postIds.length === 0) return { images };
        const d = await db();
        const rows = await d
          .select({ postId: lammaPostImages.postId, url: lammaPostImages.url })
          .from(lammaPostImages)
          .where(inArray(lammaPostImages.postId, input.postIds))
          .orderBy(asc(lammaPostImages.position), asc(lammaPostImages.id));
        for (const row of rows) (images[row.postId] ??= []).push(row.url);
        return { images };
      }),

    remove: lammaAuthedProcedure.input(z.object({ postId: z.number().int().positive(), url: z.string().max(1024) })).mutation(async ({ ctx, input }) => {
      const d = await db();
      const post = (await d.select({ userId: lammaPosts.userId }).from(lammaPosts).where(eq(lammaPosts.id, input.postId)).limit(1))[0];
      if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "المنشور غير موجود" });
      if (post.userId !== ctx.lammaUser.id) throw new TRPCError({ code: "FORBIDDEN", message: "لا تملك هذا المنشور" });
      const rows = await d.select({ id: lammaPostImages.id, url: lammaPostImages.url }).from(lammaPostImages).where(eq(lammaPostImages.postId, input.postId));
      const target = rows.find(r => r.url === input.url);
      if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "الصورة غير موجودة" });
      await d.delete(lammaPostImages).where(eq(lammaPostImages.id, target.id));
      return { success: true };
    }),
  }),

  // ---------------------------------------------------------------
  // لوحتي: إحصاءات حقيقية + إنجازات ومستوى
  // ---------------------------------------------------------------
  me: router({
    dashboard: lammaAuthedProcedure.query(async ({ ctx }) => {
      const d = await db();
      const uid = ctx.lammaUser.id;
      const weekAgo = new Date(Date.now() - RANGE_MS.week);
      const count = sql<number>`count(*)`;
      const [me, posts, postsWeek, likesReceived, likesWeek, commentsReceived, followers, followersWeek, following, repostsReceived, joined, owned] =
        await Promise.all([
          d.select({ createdAt: lammaUsers.createdAt, interests: lammaUsers.interests }).from(lammaUsers).where(eq(lammaUsers.id, uid)).limit(1),
          d.select({ count }).from(lammaPosts).where(and(eq(lammaPosts.userId, uid), eq(lammaPosts.isArchived, false))),
          d.select({ count }).from(lammaPosts).where(and(eq(lammaPosts.userId, uid), eq(lammaPosts.isArchived, false), gte(lammaPosts.createdAt, weekAgo))),
          d.select({ count }).from(lammaLikes).innerJoin(lammaPosts, eq(lammaLikes.postId, lammaPosts.id)).where(eq(lammaPosts.userId, uid)),
          d
            .select({ count })
            .from(lammaLikes)
            .innerJoin(lammaPosts, eq(lammaLikes.postId, lammaPosts.id))
            .where(and(eq(lammaPosts.userId, uid), gte(lammaLikes.createdAt, weekAgo))),
          d.select({ count }).from(lammaComments).innerJoin(lammaPosts, eq(lammaComments.postId, lammaPosts.id)).where(eq(lammaPosts.userId, uid)),
          d.select({ count }).from(lammaFollows).where(eq(lammaFollows.followingId, uid)),
          d.select({ count }).from(lammaFollows).where(and(eq(lammaFollows.followingId, uid), gte(lammaFollows.createdAt, weekAgo))),
          d.select({ count }).from(lammaFollows).where(eq(lammaFollows.followerId, uid)),
          d.select({ count }).from(lammaReposts).innerJoin(lammaPosts, eq(lammaReposts.postId, lammaPosts.id)).where(eq(lammaPosts.userId, uid)),
          d.select({ count }).from(lammaCommunityMembers).where(eq(lammaCommunityMembers.userId, uid)),
          d.select({ count }).from(lammaCommunities).where(eq(lammaCommunities.ownerId, uid)),
        ]);

      const createdAt = me[0]?.createdAt ?? new Date();
      const stats = {
        posts: toCount(posts),
        likesReceived: toCount(likesReceived),
        commentsReceived: toCount(commentsReceived),
        followers: toCount(followers),
        following: toCount(following),
        repostsReceived: toCount(repostsReceived),
        communitiesJoined: toCount(joined),
        communitiesOwned: toCount(owned),
        accountAgeDays: Math.floor((Date.now() - new Date(createdAt).getTime()) / 86_400_000),
      };
      const achievements = computeAchievements(stats);

      const topPost = (
        await d
          .select({ post: lammaPosts })
          .from(lammaPosts)
          .where(and(eq(lammaPosts.userId, uid), eq(lammaPosts.isArchived, false)))
          .orderBy(desc(sql`${lammaPosts.likesCount} * 2 + ${lammaPosts.commentsCount} * 3`), desc(lammaPosts.id))
          .limit(1)
      )[0]?.post ?? null;

      return {
        stats,
        week: { posts: toCount(postsWeek), likesReceived: toCount(likesWeek), newFollowers: toCount(followersWeek) },
        achievements,
        level: computeLevel(achievements),
        interests: parseInterests(me[0]?.interests),
        topPost,
        memberSince: createdAt,
      };
    }),
  }),
});
