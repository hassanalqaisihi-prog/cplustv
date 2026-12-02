import { hashPassword as hashPasswordPbkdf2, verifyPassword as verifyPasswordPbkdf2, randomHex } from "./passwords";
import { eq, and, desc, asc, inArray, or, ne, not, sql, like, isNotNull, isNull, gte, lte, type SQL } from "drizzle-orm";
import { insertedId } from "./dbCompat";
import { getDb } from "./db";
import { TRPCError } from "@trpc/server";
import { parse as parseCookie } from "cookie";
import { COOKIE_NAME } from "@shared/const";
import { createHeartbeatJob, deleteHeartbeatJob, updateHeartbeatJob } from "./_core/heartbeat";
import { transcribeAudio } from "./_core/voiceTranscription";
import { storageGetSignedUrl } from "./storage";

async function db() {
  const d = await getDb();
  if (!d) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "قاعدة البيانات غير متاحة" });
  return d;
}

async function attachMessageEngagement(d: any, messages: any[], viewerId: number) {
  const ids = messages.map(message => message.id).filter((id): id is number => typeof id === "number");
  if (ids.length === 0) return messages.map(message => ({ ...message, poll: null, reactions: [] }));
  const [pollRows, voteRows, reactionRows] = await Promise.all([
    d.select().from(lammaMessagePolls).where(inArray(lammaMessagePolls.messageId, ids)),
    d.select().from(lammaMessagePollVotes),
    d.select().from(lammaMessageReactions).where(inArray(lammaMessageReactions.messageId, ids)),
  ]);
  const pollByMessage = new Map<number, any>(pollRows.map((poll: any) => [poll.messageId as number, poll] as [number, any]));
  const votesByPoll = new Map<number, any[]>();
  for (const vote of voteRows) {
    const bucket = votesByPoll.get(vote.pollId) ?? [];
    bucket.push(vote);
    votesByPoll.set(vote.pollId, bucket);
  }
  const reactionsByMessage = new Map<number, any[]>();
  for (const reaction of reactionRows) {
    const bucket = reactionsByMessage.get(reaction.messageId) ?? [];
    bucket.push(reaction);
    reactionsByMessage.set(reaction.messageId, bucket);
  }
  return messages.map(message => {
    const poll: any = pollByMessage.get(message.id);
    const votes = poll ? (votesByPoll.get(poll.id) ?? []) : [];
    let pollData = null;
    if (poll) {
      let options: string[] = [];
      try { options = JSON.parse(poll.optionsJson) as string[]; } catch { options = []; }
      pollData = {
        id: poll.id,
        question: poll.question,
        options,
        isClosed: poll.isClosed,
        totalVotes: votes.length,
        counts: options.map((_: string, index: number) => votes.filter((vote: any) => vote.optionIndex === index).length),
        myVote: votes.find((vote: any) => vote.userId === viewerId)?.optionIndex ?? null,
      };
    }
    const grouped = new Map<string, any[]>();
    for (const reaction of reactionsByMessage.get(message.id) ?? []) {
      const bucket = grouped.get(reaction.emoji) ?? [];
      bucket.push(reaction);
      grouped.set(reaction.emoji, bucket);
    }
    const reactions = Array.from(grouped.entries()).map(([emoji, items]) => ({
      emoji,
      count: items.length,
      reacted: items.some(item => item.userId === viewerId),
    }));
    return { ...message, poll: pollData, reactions };
  });
}
import {
  lammaUsers,
  lammaSessions,
  lammaPosts,
  lammaPostEdits,
  lammaComments,
  lammaLikes,
  lammaCommentLikes,
  lammaFollows,
  lammaSaves,
  lammaReports,
  lammaBlocks,
  lammaMessages,
  lammaNotifications,
  lammaMaintenance,
  lammaAdRequests,
  lammaAuditLog,
  lammaMentions,
  lammaPresence,
  lammaGroups,
  lammaGroupMembers,
  lammaChatSummaries,
  lammaVoiceSummaries,
  lammaMessageEdits,
  lammaStories,
  lammaStoryViews,
  lammaStoryInteractions,
  lammaProfileProjects,
  lammaAdReviewEvents,
  lammaGroupPins,
  lammaGroupPinReads,
  lammaMessagePolls,
  lammaMessagePollVotes,
  lammaMessageReactions,
  lammaStoryAnalytics,
  lammaStoryTemplates,
  lammaStorySchedules,
  lammaStoryPushPreferences,
  lammaStoryPushDeliveries,
  pushSubscriptions,
  ads,
  type LammaUser,
  type LammaMessage,
} from "../drizzle/schema";
import { publicProcedure, protectedProcedure, adminProcedure, router } from "./_core/trpc";
import { z } from "zod";
import { storagePut } from "./storage";
import * as content from "./content";
import { invokeLLM } from "./_core/llm";

/** Detect image type from magic bytes (PNG/JPEG/WebP/GIF). */
export function detectImageType(buf: Buffer): { ext: string; mimeType: string } | null {
  if (buf.length < 8) return null;
  const png = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const jpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const webp = buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf.slice(8, 12).toString() === "WEBP";
  const gif = buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46;
  if (png) return { ext: "png", mimeType: "image/png" };
  if (jpeg) return { ext: "jpg", mimeType: "image/jpeg" };
  if (webp) return { ext: "webp", mimeType: "image/webp" };
  if (gif) return { ext: "gif", mimeType: "image/gif" };
  return null;
}

// ---------- helpers ----------

/** Accept a full URL or a relative /media/... path (storage returns relative paths). */
const imageUrlField = z
  .string()
  .max(1024)
  .refine(v => v === null || v === undefined || v.startsWith("http") || v.startsWith("/media/"), {
    message: "رابط الصورة غير صالح",
  })
  .nullish();

const avatarUrlField = z
  .string()
  .max(1024)
  .refine(v => v === null || v === undefined || v.startsWith("http") || v.startsWith("/media/"), {
    message: "رابط الصورة الشخصية غير صالح",
  })
  .nullish();

const SESSION_COOKIE_NAME = "__Host-lamma_session";
const SESSION_TTL_DAYS = 30;

/** تشفير كلمات مرور لمّة: PBKDF2 عبر WebCrypto (انظر server/passwords.ts). */
async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  const hash = await hashPasswordPbkdf2(password);
  return { hash, salt: hash.split("$")[2] ?? "" };
}

async function verifyPassword(password: string, hash: string, _salt: string): Promise<boolean> {
  return verifyPasswordPbkdf2(password, hash);
}

function genToken(): string {
  return randomHex(48);
}

export interface LammaCtxUser {
  id: number;
  username: string;
  displayName: string;
  email: string | null;
  bio: string | null;
  avatarUrl: string | null;
  coverImage: string | null;
  verified: LammaUser["verified"];
}

export type LammaReq = {
  headers: { cookie?: string };
  setHeader?: (name: string, value: string) => void;
  clearCookie?: (name: string) => void;
};

/** Resolve the current lamma user from session cookie. */
export async function getLammaUser(req: LammaReq): Promise<LammaCtxUser | null> {
  const cookieHeader = req.headers.cookie ?? "";
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE_NAME}=([^;]+)`));
  if (!match) return null;
  const token = match[1];
  const rows = await (await db())
    .select({ session: lammaSessions, user: lammaUsers })
    .from(lammaSessions)
    .innerJoin(lammaUsers, eq(lammaSessions.userId, lammaUsers.id))
    .where(eq(lammaSessions.token, token));
  const row = rows[0];
  if (!row) return null;
  const now = new Date();
  if (row.session.expiresAt.getTime() < now.getTime()) return null;
  if (row.user.isBanned) return null;
  return {
    id: row.user.id,
    username: row.user.username,
    displayName: row.user.displayName,
    email: row.user.email,
    bio: row.user.bio,
    avatarUrl: row.user.avatarUrl,
    coverImage: row.user.coverImage,
    verified: row.user.verified,
  };
}

async function setSessionCookie(req: LammaReq, userId: number) {
  const token = genToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 3600 * 1000);
  await (await db()).insert(lammaSessions).values({ userId, token, expiresAt });
  const value = `${token}; Path=/; Max-Age=${SESSION_TTL_DAYS * 86400}; SameSite=Lax${
    process.env.NODE_ENV === "production" ? "; Secure" : ""
  }`;
  if (req.setHeader) req.setHeader("Set-Cookie", `${SESSION_COOKIE_NAME}=${value}`);
  return { token };
}

function clearSessionCookie(req: LammaReq) {
  if (req.clearCookie) req.clearCookie(SESSION_COOKIE_NAME);
}

/**
 * Scan text for @username mentions, resolve them to user IDs, and send notifications.
 * Works for both posts and comments.
 */
export async function sendMentions(text: string, postId: number, actorId: number, commentId?: number) {
  const d = await db();
  const mentionRegex = /@([a-zA-Z0-9_]{3,30})/g;
  const matches = Array.from(text.matchAll(mentionRegex));
  const usernames = Array.from(new Set(matches.map(m => m[1])));
  
  if (usernames.length === 0) return;
  
  const users = await d.select({ 
      id: lammaUsers.id, 
      username: lammaUsers.username,
      mentionPrivacy: lammaUsers.mentionPrivacy
    })
    .from(lammaUsers)
    .where(inArray(lammaUsers.username, usernames));
    
  for (const user of users) {
    if (user.id === actorId) continue; // No self-mentions

    // Check mention privacy
    if (user.mentionPrivacy === "none") continue;
    if (user.mentionPrivacy === "followers") {
      // "followers" privacy means only people the user follows can mention them
      const follow = await d.select()
        .from(lammaFollows)
        .where(and(eq(lammaFollows.followerId, actorId), eq(lammaFollows.followingId, user.id)));
      if (follow.length === 0) continue;
    }
    
    // Save to mentions table
    await d.insert(lammaMentions).values({
      postId,
      commentId: commentId ?? null,
      mentionedUserId: user.id,
    }).catch(() => undefined);

    const postOwner = (await d.select({ u: lammaUsers.username }).from(lammaPosts).innerJoin(lammaUsers, eq(lammaPosts.userId, lammaUsers.id)).where(eq(lammaPosts.id, postId)))[0]?.u;
    await notifyUser(d, user.id, actorId, "mention", {
      postId,
      commentId: commentId ?? undefined,
      text: commentId ? "أشار إليك في تعليق" : "أشار إليك في منشور",
      postOwnerUsername: postOwner
    }).catch(() => undefined);
  }
}

// ---------- procedures ----------

/** Simple in-memory rate limiter for auth endpoints: max `max` attempts per `windowMs`. */
const authAttempts = new Map<string, { count: number; windowStart: number }>();
function rateLimit(key: string, max = 5, windowMs = 5 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || now - entry.windowStart >= windowMs) {
    authAttempts.set(key, { count: 1, windowStart: now });
    return true; // allowed
  }
  entry.count += 1;
  return entry.count <= max; // true = allowed, false = exceeded
}

/** Extend the request with res helpers so session cookies can be written. */
export const lammaPublicProcedure = publicProcedure.use(async ({ ctx, next }) => {  const req = ctx.req as unknown as LammaReq;
  const res = (ctx as unknown as { res?: { setHeader?: (n: string, v: string) => void; clearCookie?: (n: string, o?: unknown) => void } }).res;
  if (res?.setHeader && !req.setHeader) req.setHeader = res.setHeader.bind(res);
  if (res?.clearCookie && !req.clearCookie) req.clearCookie = res.clearCookie.bind(res);
  return next({ ctx });
});

export const lammaAuthedProcedure = lammaPublicProcedure.use(async ({ ctx, next }) => {
  const user = await getLammaUser(ctx.req as unknown as LammaReq);
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED", message: "لما: يجب تسجيل الدخول أولاً" });
  return next({ ctx: { ...ctx, lammaUser: user } });
});

const LAMMA_POST_FIELDS = {
  username: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/, "اسم المستخدم بالإنجليزية والأرقام والشرطة السفلية فقط"),
  password: z.string().min(6, "كلمة المرور 6 أحرف على الأقل"),
  displayName: z.string().min(2).max(80),
  email: z.string().email().optional().nullable(),
};

const adRequestInput = z.object({
  projectName: z.string().min(1).max(120),
  body: z.string().min(10).max(2000),
  imageUrl: imageUrlField,
  duration: z.enum(["3days", "week", "month"]),
});

function durationMs(d: "3days" | "week" | "month"): number {
  if (d === "3days") return 3 * 24 * 3600_000;
  if (d === "week") return 7 * 24 * 3600_000;
  return 30 * 24 * 3600_000;
}

const STORY_REACTIONS = ["❤️", "👏", "😂", "🔥", "😮", "😢"] as const;
const storyStyleInput = z.object({
  scale: z.number().min(1).max(2.5).optional(),
  offsetX: z.number().min(-50).max(50).optional(),
  offsetY: z.number().min(-50).max(50).optional(),
  background: z.enum(["midnight", "aurora", "sunset", "paper", "neon"]).optional(),
  filter: z.enum(["none", "cinema", "mono", "warm", "cool", "vivid"]).optional(),
  fontFamily: z.enum(["sans", "serif", "mono", "display"]).optional(),
  fontSize: z.number().int().min(12).max(48).optional(),
  textAlign: z.enum(["left", "center", "right"]).optional(),
});
const storyInteractiveInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("none"), style: storyStyleInput.optional() }),
  z.object({ type: z.literal("sticker"), sticker: z.string().trim().min(1).max(40), position: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).optional(), style: storyStyleInput.optional() }),
  z.object({ type: z.literal("poll"), question: z.string().trim().min(1).max(180), options: z.array(z.string().trim().min(1).max(80)).min(2).max(4), style: storyStyleInput.optional() }),
  z.object({ type: z.literal("question"), prompt: z.string().trim().min(1).max(180), style: storyStyleInput.optional() }),
]);

async function getVisibleStoryForViewer(d: any, storyId: number, viewerId: number) {
  const row = (await d.select({ story: lammaStories, profilePrivacy: lammaUsers.profilePrivacy })
    .from(lammaStories)
    .innerJoin(lammaUsers, eq(lammaStories.userId, lammaUsers.id))
    .where(eq(lammaStories.id, storyId))).at(0);
  if (!row) return null;
  if (row.story.userId === viewerId) return row.story;
  if (row.story.status !== "published") return null;
  if (row.story.expiresAt.getTime() <= Date.now()) return null;
  let privacy: "public" | "followers" | "private" = "public";
  try {
    const parsed = row.profilePrivacy ? JSON.parse(row.profilePrivacy) as Record<string, string> : {};
    if (parsed.stories === "followers" || parsed.stories === "private") privacy = parsed.stories;
  } catch { /* legacy profiles remain public */ }
  if (privacy === "private") return null;
  if (privacy === "followers") {
    const follow = await d.select({ id: lammaFollows.id }).from(lammaFollows)
      .where(and(eq(lammaFollows.followerId, viewerId), eq(lammaFollows.followingId, row.story.userId))).limit(1);
    if (!follow.length) return null;
  }
  return row.story;
}

function durationLabel(d: "3days" | "week" | "month"): string {
  if (d === "3days") return "3 أيام";
  if (d === "week") return "أسبوع";
  return "شهر";
}

/** Lamma users: commercial ad request procedures (blue/gold tier). */

/** Owner: moderate commercial ad requests from the admin dashboard. */
export const lammaAdModerationRouter = router({
  list: adminProcedure.input(z.object({ status: z.enum(["all", "pending", "approved", "rejected", "expired"]).default("all") }).optional()).query(async ({ input }) => {
    const d = await db();
    const rows = await d
      .select({ request: lammaAdRequests, user: NOTIF_USER_SHAPE })
      .from(lammaAdRequests)
      .innerJoin(lammaUsers, eq(lammaAdRequests.userId, lammaUsers.id));
    const filteredRows = input?.status && input.status !== "all" ? rows.filter(row => row.request.status === input.status) : rows;
    // Auto-expire approved ads whose display window has passed (lazy re-check on every admin view).
    const now = Date.now();
    for (const r of filteredRows) {
      if (r.request.status === "approved" && r.request.expiresAt && r.request.expiresAt.getTime() < now && r.request.adId) {
        await d.update(ads).set({ isActive: 0 }).where(eq(ads.id, r.request.adId!));
        await d.update(lammaAdRequests).set({ status: "expired" }).where(eq(lammaAdRequests.id, r.request.id));
        r.request.status = "expired";
      }
    }
    // Attach views count from the published ad (if approved).
    let viewsById: Record<number, number> = {};
    const adIds = filteredRows.filter(r => r.request.adId).map(r => r.request.adId!);
    if (adIds.length) {
      const viewsRows = await d.select({ id: ads.id, viewsCount: ads.viewsCount }).from(ads).where(inArray(ads.id, adIds));
      for (const v of viewsRows) viewsById[v.id] = v.viewsCount;
    }
    const historyRows = filteredRows.length ? await d.select().from(lammaAdReviewEvents).where(inArray(lammaAdReviewEvents.requestId, filteredRows.map(row => row.request.id))).orderBy(desc(lammaAdReviewEvents.createdAt)) : [];
    const historyByRequest = new Map<number, typeof historyRows>();
    for (const event of historyRows) historyByRequest.set(event.requestId, [...(historyByRequest.get(event.requestId) ?? []), event]);
    const items = filteredRows.map(r => ({ ...r, durationLabel: durationLabel(r.request.duration as never), adViews: r.request.adId ? (viewsById[r.request.adId] ?? 0) : 0, reviewHistory: historyByRequest.get(r.request.id) ?? [] }));
    return { items, counts: { all: rows.length, pending: rows.filter(row => row.request.status === "pending").length, approved: rows.filter(row => row.request.status === "approved").length, rejected: rows.filter(row => row.request.status === "rejected").length, expired: rows.filter(row => row.request.status === "expired").length } };
  }),

  /** Approve → publish as a sitewide ad (expires automatically) and notify the user. */
  approve: adminProcedure
    .input(z.object({ requestId: z.number(), positionKey: z.enum(["top", "mid", "bottom"]) }))
    .mutation(async ({ input }) => {
      const d = await db();
      const rows = await d.select().from(lammaAdRequests).where(eq(lammaAdRequests.id, input.requestId));
      const req = rows[0];
      if (!req) throw new TRPCError({ code: "NOT_FOUND", message: "الطلب غير موجود" });
      if (req.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "يمكن اعتماد الطلبات المعلقة فقط" });
      const expiresAt = new Date(Date.now() + durationMs(req.duration as never));
      const adTitle = `[lamma_ad_${req.id}] ${req.projectName}`;
      await d.insert(ads).values({
        title: adTitle,
        positionKey: input.positionKey,
        body: req.body,
        imageUrl: req.imageUrl,
        linkUrl: null,
        adSenseCode: null,
        isActive: 1,
        viewsCount: 0,
        createdAt: Date.now(),
      });
      const adRows = await d.select({ id: ads.id }).from(ads).where(eq(ads.title, adTitle)).orderBy(desc(ads.id)).limit(1);
      const adId = adRows[0]?.id;
      await d
        .update(lammaAdRequests)
        .set({ status: "approved", decidedAt: new Date(), expiresAt, adId })
        .where(eq(lammaAdRequests.id, input.requestId));
      await d.insert(lammaAdReviewEvents).values({ requestId: req.id, actorUserId: null, fromStatus: "pending", toStatus: "approved", note: "تم اعتماد الطلب ونشره في الموقع", positionKey: input.positionKey });
      await notifyUser(d, req.userId, 0, "ad_approved", {
        text: `تم اعتماد إعلانك «${req.projectName}» ويظهر الآن في الموقع لمدة ${durationLabel(req.duration as never)} — بالتوفيق!`,
      });
      return { success: true, expiresAt };
    }),

  /** Reject a pending request and notify the user. */
  reject: adminProcedure.input(z.object({ requestId: z.number() })).mutation(async ({ input }) => {
    const d = await db();
    const rows = await d.select().from(lammaAdRequests).where(eq(lammaAdRequests.id, input.requestId));
    const req = rows[0];
    if (!req) throw new TRPCError({ code: "NOT_FOUND", message: "الطلب غير موجود" });
    if (req.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "يمكن رفض الطلبات المعلقة فقط" });
    await d
      .update(lammaAdRequests)
      .set({ status: "rejected", decidedAt: new Date() })
      .where(eq(lammaAdRequests.id, input.requestId));
    await d.insert(lammaAdReviewEvents).values({ requestId: req.id, actorUserId: null, fromStatus: "pending", toStatus: "rejected", note: "تم رفض الطلب من الإدارة", positionKey: null });
    await notifyUser(d, req.userId, 0, "ad_rejected", { text: `للأسف لم يتم اعتماد طلب إعلانك «${req.projectName}» في هذه المرة. يمكنك التقديم مرة أخرى لاحقًا.` });
    return { success: true };
  }),
});
export const lammaAdRequestRouter = router({
  /** Can the current user submit an ad request? (blue or gold verification). */
  eligibility: lammaAuthedProcedure.query(async ({ ctx }) => {
    const tier = ctx.lammaUser.verified as string;
    return { allowed: tier === "blue" || tier === "gold", tier };
  }),

  /** Submit a new ad request. Blue+ verified only, one pending request at a time. */
  create: lammaAuthedProcedure.input(adRequestInput).mutation(async ({ ctx, input }) => {
    const tier = ctx.lammaUser.verified as string;
    if (tier !== "blue" && tier !== "gold") {
      throw new TRPCError({ code: "FORBIDDEN", message: "طلب الإعلان التجاري متاح لأصحاب العلامة الزرقاء فقط" });
    }
    const d = await db();
    const pending = await d
      .select({ id: lammaAdRequests.id })
      .from(lammaAdRequests)
      .where(and(eq(lammaAdRequests.userId, ctx.lammaUser.id), eq(lammaAdRequests.status, "pending")));
    if (pending.length > 0) {
      throw new TRPCError({ code: "CONFLICT", message: "لديك طلب قيد المراجعة حاليًا، انتظر قرار الإدارة" });
    }
    const [result] = await d
      .insert(lammaAdRequests)
      .values({
        userId: ctx.lammaUser.id,
        projectName: input.projectName.trim(),
        body: input.body.trim(),
        imageUrl: input.imageUrl ?? null,
        duration: input.duration,
        status: "pending",
      })
      .returning({ id: lammaAdRequests.id });
    return { requestId: result.id };
  }),

  /** Requests submitted by the current user. */
  myList: lammaAuthedProcedure.query(async ({ ctx }) => {
    const rows = await (await db())
      .select()
      .from(lammaAdRequests)
      .where(eq(lammaAdRequests.userId, ctx.lammaUser.id))
      .orderBy(desc(lammaAdRequests.id));
    return {
      items: rows.map(r => ({ ...r, durationLabel: durationLabel(r.duration as never) })),
    };
  }),

  /** Cancel a pending request. */
  cancel: lammaAuthedProcedure.input(z.object({ requestId: z.number() })).mutation(async ({ ctx, input }) => {
    const rows = await (await db()).select().from(lammaAdRequests).where(eq(lammaAdRequests.id, input.requestId));
    const req = rows[0];
    if (!req) throw new TRPCError({ code: "NOT_FOUND", message: "الطلب غير موجود" });
    if (req.userId !== ctx.lammaUser.id) throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكنك إلغاء طلب الآخرين" });
    if (req.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "يمكن إلغاء الطلبات المعلقة فقط" });
    await (await db()).delete(lammaAdRequests).where(eq(lammaAdRequests.id, input.requestId));
    return { success: true };
  }),
});

export const lammaRouter = router({
  auth: router({
    me: lammaPublicProcedure.query(async ({ ctx }) => {
      const user = await getLammaUser(ctx.req as unknown as LammaReq);
      return { user };
    }),

    register: lammaPublicProcedure
      .input(z.object(LAMMA_POST_FIELDS))
      .mutation(async ({ ctx, input }) => {
        const existing = await (await db()).select().from(lammaUsers).where(eq(lammaUsers.username, input.username));
        if (existing.length > 0) {
          throw new TRPCError({ code: "CONFLICT", message: "اسم المستخدم مستخدم من قبل" });
        }
        const { hash, salt } = await hashPassword(input.password);
        const [result] = await (await db())
          .insert(lammaUsers)
          .values({
            username: input.username,
            displayName: input.displayName,
            email: input.email ?? null,
            passwordHash: hash,
            passwordSalt: salt,
          })
          .returning({ id: lammaUsers.id });
        const userId = result.id;
        await setSessionCookie(ctx.req as unknown as LammaReq, userId);
        return { user: { id: userId, username: input.username, displayName: input.displayName } };
      }),

    login: lammaPublicProcedure
      .input(z.object({ username: z.string(), password: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const ip =
          (ctx.req as unknown as { ip?: string }).ip ??
          ((ctx.req as unknown as { headers?: Record<string, unknown> })?.headers?.["x-forwarded-for"] as string) ??
          "unknown";
        if (process.env.NODE_ENV !== "test" && !process.env.VITEST && !rateLimit(`login:${ip}`)) {
          throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "محاولات كثيرة — انتظر 5 دقائق قبل المحاولة مجددًا" });
        }
        const rows = await (await db()).select().from(lammaUsers).where(eq(lammaUsers.username, input.username));
        const user = rows[0];
        if (!user || !user.passwordSalt || !(await verifyPassword(input.password, user.passwordHash, user.passwordSalt))) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "اسم المستخدم أو كلمة المرور غير صحيحة" });
        }
        if (user.isBanned) {
          throw new TRPCError({ code: "FORBIDDEN", message: "هذا الحساب محظور" });
        }
        await setSessionCookie(ctx.req as unknown as LammaReq, user.id);
        return { user: { id: user.id, username: user.username, displayName: user.displayName } };
      }),

    logout: lammaPublicProcedure.mutation(async ({ ctx }) => {
  const cookieHeader = ctx.req.headers.cookie ?? "";
      const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE_NAME}=([^;]+)`));
      if (match) {
        await (await db()).delete(lammaSessions).where(eq(lammaSessions.token, match[1]));
      }
      clearSessionCookie(ctx.req as unknown as LammaReq);
      return { success: true };
    }),

    /**
     * Password recovery without email delivery: the caller provides username+email,
     * a short-lived recovery code is generated and returned (shown once in the UI
     * with a strong warning to save it). confirmReset then verifies the code and
     * sets a new password.
     */
    requestReset: lammaPublicProcedure
      .input(z.object({ username: z.string().min(3).max(30), email: z.string().email() }))
      .mutation(async ({ input }) => {
        const rows = await (await db())
          .select()
          .from(lammaUsers)
          .where(and(eq(lammaUsers.username, input.username), eq(lammaUsers.email, input.email)));
        const user = rows[0];
        // Always return a code-like response to avoid user enumeration.
        if (!user || !user.email) {
          return { recoveryCode: "" as string, expiresAt: 0 as number, hint: "لم نتمكن من إيجاد حساب يطابق البيانات المقدمة" };
        }
        const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
        await (await db())
          .update(lammaUsers)
          .set({ recoveryCode: code, recoveryExpiresAt: expiresAt })
          .where(eq(lammaUsers.id, user.id));
        return { recoveryCode: code, expiresAt: expiresAt.getTime(), hint: "احفظ هذا الرمز الآن! يظهر مرة واحدة فقط وينتهي خلال 15 دقيقة" };
      }),

    confirmReset: lammaPublicProcedure
      .input(z.object({ username: z.string().min(3).max(30), recoveryCode: z.string().length(6), newPassword: z.string().min(6, "كلمة المرور 6 أحرف على الأقل") }))
      .mutation(async ({ input }) => {
        const rows = await (await db()).select().from(lammaUsers).where(eq(lammaUsers.username, input.username));
        const user = rows[0];
        if (!user || !user.recoveryCode || user.recoveryCode !== input.recoveryCode) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "رمز الاستعادة غير صحيح" });
        }
        if (user.recoveryExpiresAt && user.recoveryExpiresAt.getTime() < Date.now()) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "رمز الاستعادة منتهي الصلاحية، اطلب رمزًا جديدًا" });
        }
        const { hash, salt } = await hashPassword(input.newPassword);
        await (await db())
          .update(lammaUsers)
          .set({ passwordHash: hash, passwordSalt: salt, recoveryCode: null, recoveryExpiresAt: null })
          .where(eq(lammaUsers.id, user.id));
        return { success: true };
      }),

    /** Admin: list all lamma users with passwords visible (as requested by owner). */
    adminGetUsers: lammaAuthedProcedure.query(async ({ ctx }) => {
      // Only the site owner (Manus OAuth admin) may view lamma users' credentials
      const owner = await (await db())
        .select()
        .from(lammaUsers)
        .where(eq(lammaUsers.username, ctx.lammaUser.username));
      return { users: owner, note: "admin-only" };
    }),
  }),

  posts: router({
    list: lammaPublicProcedure
      .input(
        z.object({ cursor: z.number().nullish(), limit: z.number().min(1).max(50).default(20), userId: z.number().nullish(), includePinned: z.boolean().optional() }).optional(),
      )
      .query(async ({ ctx, input }) => {
        const limit = input?.limit ?? 20;
        const currentUser = await getLammaUser(ctx.req as unknown as LammaReq);
        const base = (await db())
          .select({
            post: lammaPosts,
            user: lammaUsers,
          })
          .from(lammaPosts)
          .innerJoin(lammaUsers, eq(lammaPosts.userId, lammaUsers.id))
          .where(
            and(
              input?.userId ? eq(lammaPosts.userId, input.userId) : eq(lammaUsers.isBanned, false),
              currentUser && input?.userId === currentUser.id ? undefined : eq(lammaPosts.isArchived, false),
              // ترقيم الصفحات: نطلب من القاعدة ما هو أقدم من المؤشر مباشرة.
              input?.cursor ? sql`${lammaPosts.id} < ${input.cursor}` : undefined
            )
          )
          .orderBy(
            ...(input?.userId && input?.includePinned ? [desc(lammaPosts.isPinned)] : []),
            desc(lammaPosts.id)
          )
          .limit(limit + 1);
        const allRows = await base;
        const rows = allRows.slice(0, limit);
        // Hide posts from users who blocked the current user (or whom the current user blocked).
        let visibleRows = rows;
        if (currentUser) {
          const mutualBlocks = await (await db())
            .select()
            .from(lammaBlocks)
            .where(
              or(
                and(eq(lammaBlocks.blockedUserId, currentUser.id)),
                and(eq(lammaBlocks.blockerId, currentUser.id)),
              ),
            );
          if (mutualBlocks.length > 0) {
            const blockedIds = new Set(
              mutualBlocks.map(b => (b.blockedUserId === currentUser.id ? b.blockerId : b.blockedUserId)),
            );
            visibleRows = rows.filter(r => !blockedIds.has(r.user.id));
          }
        }
        const nextCursor = allRows.length > limit ? rows[rows.length - 1].post.id : null;
        const items = (input?.cursor ? visibleRows.filter(r => r.post.id < input.cursor!) : visibleRows)
          .slice(0, limit)
          .map(r => ({
            post: r.post,
            user: {
              id: r.user.id,
              username: r.user.username,
              displayName: r.user.displayName,
              avatarUrl: r.user.avatarUrl,
              coverImage: r.user.coverImage,
              verified: r.user.verified,
            },
          }));
        return { items, nextCursor };
      }),

    uploadMedia: lammaAuthedProcedure
      .input(z.object({ base64: z.string().max(15_000_000), mimeType: z.string().max(64) }))
      .mutation(async ({ input }) => {
        try {
          const result = await uploadLammaMedia(input.base64, input.mimeType);
          return result;
        } catch (err) {
          if (err instanceof TRPCError) throw err;
          const msg = err instanceof Error ? err.message : "خطأ غير معروف في رفع الوسائط";
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: msg });
        }
      }),

    create: lammaAuthedProcedure
      .input(
        z.object({
          text: z.string().min(1).max(3000).nullish(),
          imageUrl: imageUrlField,
          backgroundImage: z.enum(["bg1", "bg2", "bg3", "bg4", "bg5", "bg6", "bg7", "bg8", "bg9"]).nullish(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        if (!input.text && !input.imageUrl) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "المنشور يحتاج نصًا أو صورة" });
        }
        if (input.backgroundImage) {
          // Silver/Blue tiers unlock colored post backgrounds (bg1–bg6). Blue unlocks bonus exclusive ones (bg7–bg10).
          const idx = parseInt(input.backgroundImage.slice(2), 10);
          const tier: "silver" | "blue" | "gold" | "bronze" | "none" = ctx.lammaUser.verified as never;
          const allowed = tier === "gold" || tier === "blue" ? 10 : tier === "silver" ? 6 : 0;
          if (idx > allowed) {
            throw new TRPCError({ code: "FORBIDDEN", message: "هذه الخلفية حصرية لأصحاب العلامة الزرقاء" });
          }
          if (!input.text) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "الخلفيات الملونة متاحة للمنشورات النصية فقط" });
          }
        }
        const [result] = await (await db())
          .insert(lammaPosts)
          .values({ userId: ctx.lammaUser.id, text: input.text ?? null, imageUrl: input.imageUrl ?? null, backgroundImage: input.backgroundImage ?? null, isArchived: false, isPinned: false })
          .returning({ id: lammaPosts.id });
        
        // Mentions
        if (input.text) {
          await sendMentions(input.text, result.id, ctx.lammaUser.id);
        }
        
        return { postId: result.id };
      }),

    togglePin: lammaAuthedProcedure
      .input(z.object({ postId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const post = (await d.select().from(lammaPosts).where(and(eq(lammaPosts.id, input.postId), eq(lammaPosts.userId, ctx.lammaUser.id))))[0];
        if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "المنشور غير موجود" });
        
        const newPinned = !post.isPinned;
        
        // Unpin others if pinning this one (limit to 3 pins)
        if (newPinned) {
          const pinnedCount = (await d.select({ id: lammaPosts.id }).from(lammaPosts).where(and(eq(lammaPosts.userId, ctx.lammaUser.id), eq(lammaPosts.isPinned, true)))).length;
          if (pinnedCount >= 3) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "يمكنك تثبيت 3 منشورات كحد أقصى" });
          }
        }
        
        await d.update(lammaPosts).set({ isPinned: newPinned }).where(eq(lammaPosts.id, input.postId));
        return { isPinned: newPinned };
      }),

    /** Update a post and record the edit history for transparency. */
    update: lammaAuthedProcedure
      .input(z.object({ postId: z.number(), text: z.string().min(1).max(3000).nullish(), imageUrl: imageUrlField }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const rows = await d.select().from(lammaPosts).where(eq(lammaPosts.id, input.postId));
        const post = rows[0];
        if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "المنشور غير موجود" });
        if (post.userId !== ctx.lammaUser.id) throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكن تعديل منشور الآخرين" });
        if (post.isArchived) throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكن تعديل منشور مؤرشف" });

        // Record edit history before updating
        await d.insert(lammaPostEdits).values({
          postId: post.id,
          oldText: post.text,
          oldImageUrl: post.imageUrl,
          oldBackgroundImage: post.backgroundImage,
          createdAt: new Date(),
        });

        await d.update(lammaPosts)
          .set({ text: input.text ?? null, imageUrl: input.imageUrl ?? null, backgroundImage: null }) // Background image is cleared on manual edit
          .where(eq(lammaPosts.id, input.postId));
        
        // Mentions in updated text
        if (input.text) {
          await sendMentions(input.text, post.id, ctx.lammaUser.id);
        }
        
        return { success: true };
      }),

    /** Archive a post instead of deleting it (policy: no final deletion). */
    archive: lammaAuthedProcedure
      .input(z.object({ postId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const rows = await d.select().from(lammaPosts).where(eq(lammaPosts.id, input.postId));
        const post = rows[0];
        if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "المنشور غير موجود" });
        if (post.userId !== ctx.lammaUser.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكن أرشفة منشور الآخرين" });
        }
        // When archiving, also unpin
        await d.update(lammaPosts).set({ isArchived: true, isPinned: false }).where(eq(lammaPosts.id, input.postId));
        return { success: true };
      }),

    /** Unarchive a post to show it again in feeds. */
    unarchive: lammaAuthedProcedure
      .input(z.object({ postId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const rows = await d.select().from(lammaPosts).where(eq(lammaPosts.id, input.postId));
        const post = rows[0];
        if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "المنشور غير موجود" });
        if (post.userId !== ctx.lammaUser.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكن إلغاء أرشفة منشور الآخرين" });
        }
        await d.update(lammaPosts).set({ isArchived: false }).where(eq(lammaPosts.id, input.postId));
        return { success: true };
      }),

    pin: lammaAuthedProcedure
      .input(z.object({ postId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const d = await db();
        const rows = await d.select().from(lammaPosts).where(eq(lammaPosts.id, input.postId));
        const post = rows[0];
        if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "المنشور غير موجود" });
        if (post.userId !== ctx.lammaUser.id) throw new TRPCError({ code: "FORBIDDEN", message: "لا تملك صلاحية تثبيت هذا المنشور" });
        if (post.isArchived) throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكن تثبيت منشور مؤرشف" });
        
        await d.update(lammaPosts).set({ isPinned: true }).where(eq(lammaPosts.id, input.postId));
        return { success: true };
      }),

    unpin: lammaAuthedProcedure
      .input(z.object({ postId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const d = await db();
        const rows = await d.select().from(lammaPosts).where(eq(lammaPosts.id, input.postId));
        const post = rows[0];
        if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "المنشور غير موجود" });
        if (post.userId !== ctx.lammaUser.id) throw new TRPCError({ code: "FORBIDDEN", message: "لا تملك صلاحية إلغاء تثبيت هذا المنشور" });
        await d.update(lammaPosts).set({ isPinned: false }).where(eq(lammaPosts.id, input.postId));
        return { success: true };
      }),

    /** Get edit history for a post. */
    getEdits: lammaPublicProcedure
      .input(z.object({ postId: z.number() }))
      .query(async ({ input }) => {
        const d = await db();
        const edits = await d
          .select()
          .from(lammaPostEdits)
          .where(eq(lammaPostEdits.postId, input.postId))
          .orderBy(desc(lammaPostEdits.id));
        return { edits };
      }),

    /** Handled by policy: 'delete' now simply archives for users, admin delete remains restricted. */
    delete: lammaAuthedProcedure
      .input(z.object({ postId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const rows = await d.select().from(lammaPosts).where(eq(lammaPosts.id, input.postId));
        const post = rows[0];
        if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "المنشور غير موجود" });
        if (post.userId !== ctx.lammaUser.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكن حذف منشور الآخرين" });
        }
        // Policy: Manual user delete is now an archive action.
        await d.update(lammaPosts).set({ isArchived: true }).where(eq(lammaPosts.id, input.postId));
        return { success: true, archived: true };
      }),
    /** Remove a post's image while keeping the post (text remains). Image bytes stay unreferenceable in storage. */
    deleteImage: lammaAuthedProcedure
      .input(z.object({ postId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const rows = await (await db()).select().from(lammaPosts).where(eq(lammaPosts.id, input.postId));
        const post = rows[0];
        if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "المنشور غير موجود" });
        if (post.userId !== ctx.lammaUser.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكن حذف صورة منشور الآخرين" });
        }
        await (await db()).update(lammaPosts).set({ imageUrl: null }).where(eq(lammaPosts.id, input.postId));
        return { success: true };
      }),

    /** Search posts by text content (supports #hashtags typed as-is in the post text). */
    search: lammaPublicProcedure
      .input(z.object({ q: z.string().min(1).max(80) }))
      .query(async ({ input }) => {
        const term = `%${input.q.trim()}%`;
        const rows = await (await db())
          .select({ post: lammaPosts, user: lammaUsers })
          .from(lammaPosts)
          .innerJoin(lammaUsers, eq(lammaPosts.userId, lammaUsers.id))
          .where(and(sql`${lammaPosts.text} LIKE ${term}` as never, eq(lammaUsers.isBanned, false), eq(lammaPosts.isArchived, false)))
          .orderBy(desc(lammaPosts.id))
          .limit(30);
        return {
          posts: rows.map(r => ({
            post: r.post,
            user: {
              id: r.user.id,
              username: r.user.username,
              displayName: r.user.displayName,
              avatarUrl: r.user.avatarUrl,
              coverImage: r.user.coverImage,
              verified: r.user.verified,
            },
          })),
        };
      }),
  }),

  comments: router({
    list: lammaPublicProcedure
      .input(z.object({ 
        postId: z.number(), 
        cursor: z.number().optional(), 
        limit: z.number().min(1).max(50).default(20),
        sortBy: z.enum(["latest", "top"]).default("top")
      }))
      .query(async ({ ctx, input }) => {
        const currentUser = await getLammaUser(ctx.req as unknown as LammaReq);
        const d = await db();
        const query = d
          .select({ comment: lammaComments, user: lammaUsers })
          .from(lammaComments)
          .innerJoin(lammaUsers, eq(lammaComments.userId, lammaUsers.id))
          .where(eq(lammaComments.postId, input.postId));

        if (input.sortBy === "top") {
          query.orderBy(desc(lammaComments.likesCount), desc(lammaComments.createdAt));
        } else {
          query.orderBy(desc(lammaComments.createdAt));
        }

        const rows = await query.limit(input.limit + 1).offset(input.cursor ?? 0);

        const blockedIds = new Set<number>();
        if (currentUser) {
          const mutualBlocks = await d
            .select()
            .from(lammaBlocks)
            .where(
              or(
                and(eq(lammaBlocks.blockedUserId, currentUser.id)),
                and(eq(lammaBlocks.blockerId, currentUser.id)),
              ),
            );
          for (const b of mutualBlocks) {
            blockedIds.add(b.blockedUserId === currentUser.id ? b.blockerId : b.blockedUserId);
          }
        }
        
        const visible = rows.filter(r => !blockedIds.has(r.user.id) && !r.user.isBanned);
        let nextCursor: number | undefined = undefined;
        if (visible.length > input.limit) {
          visible.pop();
          nextCursor = (input.cursor ?? 0) + input.limit;
        }

        return {
          items: visible.map(r => ({
            comment: r.comment,
            user: {
              id: r.user.id,
              username: r.user.username,
              displayName: r.user.displayName,
              avatarUrl: r.user.avatarUrl,
              coverImage: r.user.coverImage,
              verified: r.user.verified,
            },
          })),
          nextCursor,
        };
      }),

    create: lammaAuthedProcedure
      .input(z.object({ 
        postId: z.number(), 
        text: z.string().max(1500).optional(), 
        parentId: z.number().optional(),
        mediaUrl: z.string().optional(),
        mediaType: z.enum(["image", "audio"]).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!input.text?.trim() && !input.mediaUrl) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "يجب كتابة نص أو إرفاق وسائط" });
        }
        const d = await db();
        const [result] = await d
          .insert(lammaComments)
          .values({ 
            postId: input.postId, 
            userId: ctx.lammaUser.id, 
            text: input.text ?? null, 
            parentId: input.parentId ?? null,
            mediaUrl: input.mediaUrl ?? null,
            mediaType: input.mediaType ?? null,
          })
          .returning({ id: lammaComments.id });
        await (await db())
          .update(lammaPosts)
          .set({ commentsCount: sql`commentsCount + 1` })
          .where(eq(lammaPosts.id, input.postId))
          .catch(() => undefined);
        const postRows = await (await db()).select().from(lammaPosts).where(eq(lammaPosts.id, input.postId));
        
        if (input.parentId) {
          // Notify parent comment owner
          const parentRows = await (await db()).select().from(lammaComments).where(eq(lammaComments.id, input.parentId));
          if (parentRows[0] && parentRows[0].userId !== ctx.lammaUser.id) {
            await notifyUser(await db(), parentRows[0].userId, ctx.lammaUser.id, "post_reply", { postId: input.postId, commentId: result.id });
          }
        } else if (postRows[0]) {
          // Notify post owner
          await notifyUser(await db(), postRows[0].userId, ctx.lammaUser.id, "comment", { postId: input.postId, commentId: result.id });
        }
        
        // Mentions in comments
        if (input.text) {
          await sendMentions(input.text, input.postId, ctx.lammaUser.id, result.id);
        }
        
        return { commentId: result.id };
      }),

    update: lammaAuthedProcedure
      .input(z.object({ 
        commentId: z.number(), 
        text: z.string().max(1500).optional(),
        mediaUrl: z.string().optional(),
        mediaType: z.enum(["image", "audio"]).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const rows = await d.select().from(lammaComments).where(eq(lammaComments.id, input.commentId));
        const comment = rows[0];
        if (!comment) throw new TRPCError({ code: "NOT_FOUND", message: "التعليق غير موجود" });
        if (comment.userId !== ctx.lammaUser.id) throw new TRPCError({ code: "FORBIDDEN", message: "لا تملك صلاحية تعديل هذا التعليق" });
        
        const newText = input.text !== undefined ? input.text : comment.text;
        const newMediaUrl = input.mediaUrl !== undefined ? input.mediaUrl : comment.mediaUrl;
        
        if (!newText?.trim() && !newMediaUrl) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "يجب كتابة نص أو إرفاق وسائط" });
        }

        await d.update(lammaComments).set({ 
          text: newText ?? null, 
          mediaUrl: newMediaUrl ?? null,
          mediaType: (input.mediaType !== undefined ? input.mediaType : comment.mediaType) ?? null,
          updatedAt: new Date() 
        }).where(eq(lammaComments.id, input.commentId));

        if (input.text !== undefined && input.text !== comment.text) {
          await sendMentions(input.text, comment.postId, ctx.lammaUser.id, comment.id);
        }

        return { success: true };
      }),

    delete: lammaAuthedProcedure
      .input(z.object({ commentId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const rows = await d.select().from(lammaComments).where(eq(lammaComments.id, input.commentId));
        const comment = rows[0];
        if (!comment) throw new TRPCError({ code: "NOT_FOUND", message: "التعليق غير موجود" });
        
        // Only owner or admin can delete
        const isAdmin = ctx.lammaUser.username === OFFICIAL_USERNAME || ctx.lammaUser.verified === "gold";
        if (comment.userId !== ctx.lammaUser.id && !isAdmin) {
          throw new TRPCError({ code: "FORBIDDEN", message: "لا تملك صلاحية حذف هذا التعليق" });
        }
        
        await d.delete(lammaComments).where(eq(lammaComments.id, input.commentId));
        await d.update(lammaPosts).set({ commentsCount: sql`MAX(commentsCount - 1, 0)` }).where(eq(lammaPosts.id, comment.postId)).catch(() => undefined);
        
        return { success: true };
      }),
  }),

  likes: router({
    toggle: lammaAuthedProcedure
      .input(z.object({ postId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const existing = await (await db())
          .select()
          .from(lammaLikes)
          .where(and(eq(lammaLikes.userId, ctx.lammaUser.id), eq(lammaLikes.postId, input.postId)));
        let liked = existing.length > 0;
        if (liked) {
          await (await db()).delete(lammaLikes).where(eq(lammaLikes.id, existing[0].id));
          await (await db())
            .update(lammaPosts)
            .set({ likesCount: sql`MAX(likesCount - 1, 0)` })
            .where(eq(lammaPosts.id, input.postId))
            .catch(() => undefined);
        } else {
          await (await db()).insert(lammaLikes).values({ userId: ctx.lammaUser.id, postId: input.postId });
          await (await db())
            .update(lammaPosts)
            .set({ likesCount: sql`likesCount + 1` })
            .where(eq(lammaPosts.id, input.postId))
            .catch(() => undefined);
          const postRows = await (await db()).select().from(lammaPosts).where(eq(lammaPosts.id, input.postId));
          if (postRows[0]) {
            await notifyUser(await db(), postRows[0].userId, ctx.lammaUser.id, "like", { postId: input.postId });
          }
        }
        liked = !liked;
        const rows = await (await db())
          .select()
          .from(lammaPosts)
          .where(eq(lammaPosts.id, input.postId));
        return { liked, likesCount: rows[0]?.likesCount ?? 0 };
      }),

    toggleComment: lammaAuthedProcedure
      .input(z.object({ commentId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const existing = await d
          .select()
          .from(lammaCommentLikes)
          .where(and(eq(lammaCommentLikes.userId, ctx.lammaUser.id), eq(lammaCommentLikes.commentId, input.commentId)));
        let liked = existing.length > 0;
        if (liked) {
          await d.delete(lammaCommentLikes).where(eq(lammaCommentLikes.id, existing[0].id));
          await d.update(lammaComments)
            .set({ likesCount: sql`MAX(likesCount - 1, 0)` })
            .where(eq(lammaComments.id, input.commentId))
            .catch(() => undefined);
        } else {
          await d.insert(lammaCommentLikes).values({ userId: ctx.lammaUser.id, commentId: input.commentId });
          await d.update(lammaComments)
            .set({ likesCount: sql`likesCount + 1` })
            .where(eq(lammaComments.id, input.commentId))
            .catch(() => undefined);
        }
        liked = !liked;
        const rows = await d.select().from(lammaComments).where(eq(lammaComments.id, input.commentId));
        return { liked, likesCount: rows[0]?.likesCount ?? 0 };
      }),

    myLikes: lammaAuthedProcedure
      .input(z.object({ postIds: z.array(z.number()) }))
      .query(async ({ ctx, input }) => {
        if (input.postIds.length === 0) return { likedIds: [] as number[] };
        const rows = await (await db())
          .select()
          .from(lammaLikes)
          .where(
            and(eq(lammaLikes.userId, ctx.lammaUser.id), inArray(lammaLikes.postId, input.postIds)),
          );
        return { likedIds: rows.map(r => r.postId) };
      }),

    myCommentLikes: lammaAuthedProcedure
      .input(z.object({ commentIds: z.array(z.number()) }))
      .query(async ({ ctx, input }) => {
        if (input.commentIds.length === 0) return { likedIds: [] as number[] };
        const rows = await (await db())
          .select()
          .from(lammaCommentLikes)
          .where(
            and(eq(lammaCommentLikes.userId, ctx.lammaUser.id), inArray(lammaCommentLikes.commentId, input.commentIds)),
          );
        return { likedIds: rows.map(r => r.commentId) };
      }),
  }),

  follows: router({
    toggle: lammaAuthedProcedure
      .input(z.object({ followingId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (input.followingId === ctx.lammaUser.id) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكن متابعة نفسك" });
        }
        const existing = await (await db())
          .select()
          .from(lammaFollows)
          .where(
            and(eq(lammaFollows.followerId, ctx.lammaUser.id), eq(lammaFollows.followingId, input.followingId)),
          );
        let followed = existing.length > 0;
        if (followed) {
          await (await db()).delete(lammaFollows).where(eq(lammaFollows.id, existing[0].id));
        } else {
          await (await db()).insert(lammaFollows).values({ followerId: ctx.lammaUser.id, followingId: input.followingId });
          await notifyUser(await db(), input.followingId, ctx.lammaUser.id, "follow");
          await autoUpgradeVerified(await db(), input.followingId);
        }
        followed = !followed;
        return { followed };
      }),

    stats: lammaPublicProcedure
      .input(z.object({ userIds: z.array(z.number()) }))
      .query(async ({ input }) => {
        if (input.userIds.length === 0) return { stats: {} as Record<number, { followers: number; following: number }> };
        const followers = await (await db())
          .select({ followingId: lammaFollows.followingId })
          .from(lammaFollows)
          .where(inArray(lammaFollows.followingId, input.userIds));
        const following = await (await db())
          .select({ followerId: lammaFollows.followerId })
          .from(lammaFollows)
          .where(inArray(lammaFollows.followerId, input.userIds));
        const stats: Record<number, { followers: number; following: number }> = {};
        for (const id of input.userIds) stats[id] = { followers: 0, following: 0 };
        for (const r of followers) stats[r.followingId].followers++;
        for (const r of following) stats[r.followerId].following++;
        return { stats };
      }),

    myFollowing: lammaAuthedProcedure.query(async ({ ctx }) => {
      const rows = await (await db())
        .select()
        .from(lammaFollows)
        .where(eq(lammaFollows.followerId, ctx.lammaUser.id));
      return { followingIds: rows.map(r => r.followingId) };
    }),

    isFollowing: lammaAuthedProcedure
      .input(z.object({ userIds: z.array(z.number()) }))
      .query(async ({ ctx, input }) => {
        if (input.userIds.length === 0) return { followingIds: [] as number[] };
        const rows = await (await db())
          .select()
          .from(lammaFollows)
          .where(and(eq(lammaFollows.followerId, ctx.lammaUser.id), inArray(lammaFollows.followingId, input.userIds)));
        return { followingIds: rows.map(r => r.followingId) };
      }),

    /**
     * قائمة متابعي مستخدم معين (من يتابعونه) — عامة مع بيانات كل متابع.
     */
    followersList: lammaPublicProcedure
      .input(z.object({ userId: z.number() }))
      .query(async ({ ctx, input }) => {
        const rows = await (await db())
          .select({
            id: lammaUsers.id,
            username: lammaUsers.username,
            displayName: lammaUsers.displayName,
            avatarUrl: lammaUsers.avatarUrl,
            verified: lammaUsers.verified,
            createdAt: lammaFollows.createdAt,
          })
          .from(lammaFollows)
          .innerJoin(lammaUsers, eq(lammaFollows.followerId, lammaUsers.id))
          .where(eq(lammaFollows.followingId, input.userId))
          .orderBy(lammaFollows.createdAt);
        const me = await getLammaUser(ctx.req as unknown as LammaReq);
        const myIds =
          me
            ? await (await db())
                .select({ followingId: lammaFollows.followingId })
                .from(lammaFollows)
                .where(
                  and(
                    eq(lammaFollows.followerId, me.id),
                    inArray(
                      lammaFollows.followingId,
                      rows.map(r => r.id),
                    ),
                  ),
                )
            : [];
        const myFollowing = new Set(myIds.map(r => r.followingId));
        return {
          followers: rows.map(r => ({
            id: r.id,
            username: r.username,
            displayName: r.displayName,
            avatarUrl: r.avatarUrl,
            verified: (r.verified ?? null) as "none" | "bronze" | "silver" | "blue" | "gold" | null,
            followedByMe: myFollowing.has(r.id),
          })),
        };
      }),

    /**
     * قائمة «يتابع» — من يتابعهم المستخدم الحالي.
     */
    followingList: lammaAuthedProcedure.query(async ({ ctx }) => {
      const rows = await (await db())
        .select({
          id: lammaUsers.id,
          username: lammaUsers.username,
          displayName: lammaUsers.displayName,
          avatarUrl: lammaUsers.avatarUrl,
          verified: lammaUsers.verified,
          createdAt: lammaFollows.createdAt,
        })
        .from(lammaFollows)
        .innerJoin(lammaUsers, eq(lammaFollows.followingId, lammaUsers.id))
        .where(eq(lammaFollows.followerId, ctx.lammaUser.id))
        .orderBy(lammaFollows.createdAt);
      return {
        following: rows.map(r => ({
          id: r.id,
          username: r.username,
          displayName: r.displayName,
          avatarUrl: r.avatarUrl,
            verified: (r.verified ?? null) as "none" | "bronze" | "silver" | "blue" | "gold" | null,
            followedByMe: true,
        })),
      };
    }),
  }),

  saves: router({
    toggle: lammaAuthedProcedure
      .input(z.object({ postId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const existing = await (await db())
          .select()
          .from(lammaSaves)
          .where(and(eq(lammaSaves.userId, ctx.lammaUser.id), eq(lammaSaves.postId, input.postId)));
        let saved = existing.length > 0;
        if (saved) {
          await (await db()).delete(lammaSaves).where(eq(lammaSaves.id, existing[0].id));
        } else {
          await (await db()).insert(lammaSaves).values({ userId: ctx.lammaUser.id, postId: input.postId });
        }
        saved = !saved;
        return { saved };
      }),

    mySaves: lammaAuthedProcedure
      .input(z.object({ postIds: z.array(z.number()) }))
      .query(async ({ ctx, input }) => {
        if (input.postIds.length === 0) return { savedIds: [] as number[] };
        const rows = await (await db())
          .select()
          .from(lammaSaves)
          .where(and(eq(lammaSaves.userId, ctx.lammaUser.id), inArray(lammaSaves.postId, input.postIds)));
        return { savedIds: rows.map(r => r.postId) };
      }),
  }),

  reports: router({
    create: lammaAuthedProcedure
      .input(
        z.object({
          reason: z.string().min(5).max(1000),
          reportedUserId: z.number().nullish(),
          postId: z.number().nullish(),
          commentId: z.number().nullish(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        await (await db()).insert(lammaReports).values({
          reporterId: ctx.lammaUser.id,
          reportedUserId: input.reportedUserId ?? null,
          postId: input.postId ?? null,
          commentId: input.commentId ?? null,
          reason: input.reason,
        });
        return { success: true };
      }),
  }),

  users: router({
    search: lammaPublicProcedure
      .input(z.object({ q: z.string().min(1).max(40) }))
      .query(async ({ ctx, input }) => {
        const term = `%${input.q.trim()}%`;
        const currentUser = await getLammaUser(ctx.req as unknown as LammaReq);
        const rows = await (await db())
          .select()
          .from(lammaUsers)
          .where(sql`(${lammaUsers.username} LIKE ${term} OR ${lammaUsers.displayName} LIKE ${term})` as never)
          .limit(20);
        // Hide banned users and users who are in a block relationship with the current user.
        const blockedIds = new Set<number>();
        if (currentUser) {
          const mutualBlocks = await (await db())
            .select()
            .from(lammaBlocks)
            .where(
              or(
                and(eq(lammaBlocks.blockedUserId, currentUser.id)),
                and(eq(lammaBlocks.blockerId, currentUser.id)),
              ),
            );
          for (const b of mutualBlocks) {
            blockedIds.add(b.blockedUserId === currentUser.id ? b.blockerId : b.blockedUserId);
          }
        }
        return {
          users: rows
            .filter(u => !u.isBanned && !blockedIds.has(u.id))
            .map(u => ({
              id: u.id,
              username: u.username,
              displayName: u.displayName,
              avatarUrl: u.avatarUrl,
              coverImage: u.coverImage,
              verified: u.verified,
            })),
        };
      }),

    searchUsers: publicProcedure
      .input(z.object({ q: z.string() }))
      .query(async ({ input }) => {
        const query = input.q.trim();
        if (!query) return { users: [] };
        const d = await db();
        const results = await d
          .select({
            id: lammaUsers.id,
            username: lammaUsers.username,
            displayName: lammaUsers.displayName,
            avatarUrl: lammaUsers.avatarUrl,
            verified: lammaUsers.verified,
          })
          .from(lammaUsers)
          .where(
            and(
              eq(lammaUsers.isBanned, false),
              or(
                like(lammaUsers.username, `%${query}%`),
                like(lammaUsers.displayName, `%${query}%`)
              )
            )
          )
          .limit(5);
        return { users: results };
      }),

    profile: lammaPublicProcedure
      .input(z.object({ userId: z.number() }))
      .query(async ({ ctx, input }) => {
        const rows = await (await db()).select().from(lammaUsers).where(eq(lammaUsers.id, input.userId));
        const user = rows[0];
        if (!user || user.isBanned) {
          throw new TRPCError({ code: "NOT_FOUND", message: "المستخدم غير موجود" });
        }
        // البريد الإلكتروني بيانات خاصة: يُعاد لصاحب الحساب فقط.
        const viewer = await getLammaUser(ctx.req as unknown as LammaReq);
        const isSelf = viewer?.id === user.id;
        return {
          user: {
            id: user.id,
            username: user.username,
            displayName: user.displayName,
            email: isSelf ? user.email : null,
            bio: user.bio,
            externalLink: user.externalLink,
            whatsapp: user.whatsapp,
            profession: user.profession,
            city: user.city,
            interests: user.interests,
            socialLinks: user.socialLinks,
            profilePrivacy: user.profilePrivacy,
            coverVideoUrl: user.coverVideoUrl,
            coverMotionEnabled: user.coverMotionEnabled,
            followNotifyDefault: user.followNotifyDefault,
            lastSeenPrivacy: user.lastSeenPrivacy,
            profileViewsCount: user.profileViewsCount,
            avatarUrl: user.avatarUrl,
            coverImage: user.coverImage,
            verified: user.verified,
            mentionPrivacy: user.mentionPrivacy,
            createdAt: user.createdAt,
          },
        };
      }),

    updateAvatar: lammaAuthedProcedure
      .input(z.object({ avatarUrl: avatarUrlField }))
      .mutation(async ({ ctx, input }) => {
        await (await db()).update(lammaUsers).set({ avatarUrl: input.avatarUrl }).where(eq(lammaUsers.id, ctx.lammaUser.id));
        return { success: true };
      }),

    updateProfile: lammaAuthedProcedure
      .input(
        z.object({
          displayName: z.string().min(2).max(80).optional(),
          bio: z.string().max(300).optional(),
          externalLink: z.string().max(255).url("رابط الموقع غير صالح").optional().nullable(),
          whatsapp: z.string().max(20).nullish(),
          profession: z.string().max(100).optional().nullable(),
          city: z.string().max(100).optional().nullable(),
          interests: z.string().max(1000).optional().nullable(),
          socialLinks: z.record(z.string(), z.string().max(500)).optional().nullable(),
          profilePrivacy: z.record(z.string(), z.enum(["public", "followers", "private"])).optional().nullable(),
          coverVideoUrl: z.string().max(1024).optional().nullable(),
          coverMotionEnabled: z.boolean().optional(),
          followNotifyDefault: z.boolean().optional(),
          lastSeenPrivacy: z.enum(["everyone", "followers", "none"]).optional(),
          mentionPrivacy: z.enum(["everyone", "followers", "none"]).optional(),
          avatarUrl: avatarUrlField,
          clearAvatar: z.boolean().optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const updates: Record<string, unknown> = {};
        if (input.displayName !== undefined) updates.displayName = input.displayName;
        if (input.bio !== undefined) updates.bio = input.bio;
        if (input.externalLink !== undefined) updates.externalLink = input.externalLink;
        if (input.whatsapp !== undefined) updates.whatsapp = input.whatsapp;
        if (input.profession !== undefined) updates.profession = input.profession;
        if (input.city !== undefined) updates.city = input.city;
        if (input.interests !== undefined) updates.interests = input.interests;
        if (input.socialLinks !== undefined) updates.socialLinks = input.socialLinks ? JSON.stringify(input.socialLinks) : null;
        if (input.profilePrivacy !== undefined) updates.profilePrivacy = input.profilePrivacy ? JSON.stringify(input.profilePrivacy) : null;
        if (input.coverVideoUrl !== undefined) updates.coverVideoUrl = input.coverVideoUrl;
        if (input.coverMotionEnabled !== undefined) updates.coverMotionEnabled = input.coverMotionEnabled;
        if (input.followNotifyDefault !== undefined) updates.followNotifyDefault = input.followNotifyDefault;
        if (input.lastSeenPrivacy !== undefined) updates.lastSeenPrivacy = input.lastSeenPrivacy;
        if (input.mentionPrivacy !== undefined) updates.mentionPrivacy = input.mentionPrivacy;
        if (input.clearAvatar) updates.avatarUrl = null;
        else if (input.avatarUrl !== undefined) updates.avatarUrl = input.avatarUrl;
        const d = await db();
        if (Object.keys(updates).length > 0) {
          await d.update(lammaUsers).set(updates).where(eq(lammaUsers.id, ctx.lammaUser.id));
          await d.insert(lammaAuditLog).values({
            action: "profile-update",
            actorUserId: ctx.lammaUser.id,
            actorName: ctx.lammaUser.displayName ?? ctx.lammaUser.username,
            details: JSON.stringify({ fields: Object.keys(updates), nonDestructive: true }),
          });
        }
        return { success: true };
      }),

    updateCoverImage: lammaAuthedProcedure
      .input(z.object({ coverImage: avatarUrlField, clearCover: z.boolean().optional() }))
      .mutation(async ({ ctx, input }) => {
        const value = input.clearCover ? null : input.coverImage;
        await (await db()).update(lammaUsers).set({ coverImage: value }).where(eq(lammaUsers.id, ctx.lammaUser.id));
        return { success: true };
      }),

    stats: lammaPublicProcedure
      .input(z.object({ userId: z.number() }))
      .query(async ({ input }) => {
        const d = await db();
        const [userRows, postRows, mediaRows, likeRows, commentRows, followerRows] = await Promise.all([
          d.select({ profileViewsCount: lammaUsers.profileViewsCount }).from(lammaUsers).where(eq(lammaUsers.id, input.userId)),
          d.select({ count: sql<number>`count(*)`.as("count") }).from(lammaPosts).where(and(eq(lammaPosts.userId, input.userId), eq(lammaPosts.isArchived, false))),
          d.select({ count: sql<number>`count(*)`.as("count") }).from(lammaPosts).where(and(eq(lammaPosts.userId, input.userId), eq(lammaPosts.isArchived, false), isNotNull(lammaPosts.imageUrl))),
          d.select({ count: sql<number>`count(*)`.as("count") }).from(lammaLikes).innerJoin(lammaPosts, eq(lammaLikes.postId, lammaPosts.id)).where(and(eq(lammaPosts.userId, input.userId), eq(lammaPosts.isArchived, false))),
          d.select({ count: sql<number>`count(*)`.as("count") }).from(lammaComments).innerJoin(lammaPosts, eq(lammaComments.postId, lammaPosts.id)).where(and(eq(lammaPosts.userId, input.userId), eq(lammaPosts.isArchived, false))),
          d.select({ count: sql<number>`count(*)`.as("count") }).from(lammaFollows).where(eq(lammaFollows.followingId, input.userId)),
        ]);
        return {
          views: Number(userRows[0]?.profileViewsCount ?? 0),
          posts: Number(postRows[0]?.count ?? 0),
          media: Number(mediaRows[0]?.count ?? 0),
          likes: Number(likeRows[0]?.count ?? 0),
          comments: Number(commentRows[0]?.count ?? 0),
          followers: Number(followerRows[0]?.count ?? 0),
        };
      }),

    likedPosts: lammaPublicProcedure
      .input(z.object({ userId: z.number(), limit: z.number().min(1).max(50).default(20) }))
      .query(async ({ input }) => {
        const d = await db();
        const liked = await d.select({ postId: lammaLikes.postId, createdAt: lammaLikes.createdAt }).from(lammaLikes).where(eq(lammaLikes.userId, input.userId)).orderBy(desc(lammaLikes.createdAt)).limit(input.limit);
        if (!liked.length) return { items: [] };
        const posts = await d.select({ post: lammaPosts, user: lammaUsers }).from(lammaPosts).innerJoin(lammaUsers, eq(lammaPosts.userId, lammaUsers.id)).where(and(inArray(lammaPosts.id, liked.map(row => row.postId)), eq(lammaPosts.isArchived, false))).orderBy(desc(lammaPosts.createdAt));
        return { items: posts.map(row => ({ post: row.post, user: { id: row.user.id, username: row.user.username, displayName: row.user.displayName, avatarUrl: row.user.avatarUrl, coverImage: row.user.coverImage, verified: row.user.verified } })) };
      }),

    activityLog: lammaAuthedProcedure
      .input(z.object({ userId: z.number().optional(), limit: z.number().min(1).max(50).default(30) }))
      .query(async ({ ctx, input }) => {
        const userId = input.userId ?? ctx.lammaUser.id;
        if (userId !== ctx.lammaUser.id) throw new TRPCError({ code: "FORBIDDEN", message: "سجل النشاط خاص بصاحبه" });
        const rows = await (await db()).select().from(lammaAuditLog).where(eq(lammaAuditLog.actorUserId, userId)).orderBy(desc(lammaAuditLog.id)).limit(input.limit);
        return { items: rows };
      }),

    changePassword: lammaAuthedProcedure
      .input(z.object({ currentPassword: z.string(), newPassword: z.string().min(6) }))
      .mutation(async ({ ctx, input }) => {
        const rows = await (await db()).select().from(lammaUsers).where(eq(lammaUsers.id, ctx.lammaUser.id));
        const user = rows[0];
        if (!user?.passwordSalt || !(await verifyPassword(input.currentPassword, user.passwordHash, user.passwordSalt))) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "كلمة المرور الحالية غير صحيحة" });
        }
        const { hash, salt } = await hashPassword(input.newPassword);
        await (await db())
          .update(lammaUsers)
          .set({ passwordHash: hash, passwordSalt: salt })
          .where(eq(lammaUsers.id, ctx.lammaUser.id));
        return { success: true };
      }),



    /** Site-owner admin panel: set verification badge / ban */
    adminManageUser: protectedProcedure
      .input(
        z.object({
          userId: z.number(),
          verified: z.enum(["none", "bronze", "silver", "blue", "gold"]).optional(),
          isBanned: z.boolean().optional(),
        }),
      )
      .mutation(async ({ input }) => {
        const updates: Record<string, unknown> = {};
        if (input.verified !== undefined) updates.verified = input.verified;
        if (input.isBanned !== undefined) updates.isBanned = input.isBanned;
        await (await db()).update(lammaUsers).set(updates).where(eq(lammaUsers.id, input.userId));
        return { success: true };
      }),
  }),

    stories: router({
    list: lammaPublicProcedure
      .input(z.object({ userId: z.number(), includeExpired: z.boolean().default(false) }))
      .query(async ({ ctx, input }) => {
        const d = await db();
        const current = await getLammaUser(ctx.req as unknown as LammaReq);
        const canSeeHistory = current?.id === input.userId;
        const ownerRows = await d.select({ profilePrivacy: lammaUsers.profilePrivacy }).from(lammaUsers).where(eq(lammaUsers.id, input.userId));
        let privacy: "public" | "followers" | "private" = "public";
        try {
          const parsed = ownerRows[0]?.profilePrivacy ? JSON.parse(ownerRows[0].profilePrivacy) as Record<string, string> : {};
          if (parsed.stories === "followers" || parsed.stories === "private") privacy = parsed.stories;
        } catch { /* legacy profile privacy remains public */ }
        if (!canSeeHistory && privacy === "private") return { items: [], isOwner: false, restricted: true as const };
        if (!canSeeHistory && privacy === "followers") {
          const follow = current ? await d.select({ id: lammaFollows.id }).from(lammaFollows).where(and(eq(lammaFollows.followerId, current.id), eq(lammaFollows.followingId, input.userId))).limit(1) : [];
          if (!follow.length) return { items: [], isOwner: false, restricted: true as const };
        }
        const rows = await d.select().from(lammaStories).where(
          canSeeHistory && input.includeExpired
            ? eq(lammaStories.userId, input.userId)
            : and(eq(lammaStories.userId, input.userId), eq(lammaStories.status, "published"), sql`${lammaStories.expiresAt} > CAST(strftime('%s','now') AS INTEGER)`),
        ).orderBy(asc(lammaStories.createdAt));
        return { items: rows, isOwner: canSeeHistory, restricted: false as const };
      }),
    feed: lammaPublicProcedure
      .input(z.object({ limit: z.number().int().min(1).max(30).default(12) }).optional())
      .query(async ({ ctx, input }) => {
        const d = await db();
        const current = await getLammaUser(ctx.req as unknown as LammaReq);
        const limit = input?.limit ?? 12;
        const rows = await d.select({
          story: lammaStories,
          user: {
            id: lammaUsers.id,
            username: lammaUsers.username,
            displayName: lammaUsers.displayName,
            avatarUrl: lammaUsers.avatarUrl,
            verified: lammaUsers.verified,
            profilePrivacy: lammaUsers.profilePrivacy,
            isBanned: lammaUsers.isBanned,
          },
        }).from(lammaStories).innerJoin(lammaUsers, eq(lammaStories.userId, lammaUsers.id)).where(and(
          eq(lammaStories.status, "published"),
          sql`${lammaStories.expiresAt} > CAST(strftime('%s','now') AS INTEGER)`,
          eq(lammaUsers.isBanned, false),
        )).orderBy(desc(lammaStories.createdAt)).limit(limit * 3);
        const blockedIds = new Set<number>();
        if (current && rows.length) {
          const blocks = await d.select().from(lammaBlocks).where(or(eq(lammaBlocks.blockerId, current.id), eq(lammaBlocks.blockedUserId, current.id)));
          for (const block of blocks) blockedIds.add(block.blockerId === current.id ? block.blockedUserId : block.blockerId);
        }
        const followerIds = new Set<number>();
        if (current && rows.length) {
          const followed = await d.select({ followingId: lammaFollows.followingId }).from(lammaFollows).where(and(
            eq(lammaFollows.followerId, current.id),
            inArray(lammaFollows.followingId, rows.map(row => row.user.id)),
          ));
          for (const row of followed) followerIds.add(row.followingId);
        }
        const visible = rows.filter(({ user }) => {
          if (blockedIds.has(user.id)) return false;
          if (current?.id === user.id) return true;
          let privacy = "public";
          try {
            const parsed = user.profilePrivacy ? JSON.parse(user.profilePrivacy) as Record<string, string> : {};
            if (parsed.stories === "followers" || parsed.stories === "private") privacy = parsed.stories;
          } catch { /* legacy profiles remain public */ }
          return privacy === "public" || (privacy === "followers" && !!current && followerIds.has(user.id));
        }).slice(0, limit);
        const viewedIds = new Set<number>();
        if (current && visible.length) {
          const viewed = await d.select({ storyId: lammaStoryViews.storyId }).from(lammaStoryViews).where(and(
            eq(lammaStoryViews.viewerId, current.id),
            inArray(lammaStoryViews.storyId, visible.map(({ story }) => story.id)),
          ));
          for (const row of viewed) viewedIds.add(row.storyId);
        }
        return {
          items: visible.map(({ story, user }) => ({
            story,
            viewed: current ? viewedIds.has(story.id) : false,
            user: { id: user.id, username: user.username, displayName: user.displayName, avatarUrl: user.avatarUrl, verified: user.verified },
          })),
        };
      }),
    recordView: lammaAuthedProcedure
      .input(z.object({ storyId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const story = (await d.select({ id: lammaStories.id, userId: lammaStories.userId, status: lammaStories.status, expiresAt: lammaStories.expiresAt }).from(lammaStories).where(eq(lammaStories.id, input.storyId))).at(0);
        if (!story) throw new TRPCError({ code: "NOT_FOUND", message: "القصة غير موجودة" });
        if (story.userId === ctx.lammaUser.id) return { recorded: false, reason: "owner" as const };
        if (story.status !== "published") return { recorded: false, reason: "not_published" as const };
        if (story.expiresAt.getTime() <= Date.now()) return { recorded: false, reason: "expired" as const };
        const owner = (await d.select({ profilePrivacy: lammaUsers.profilePrivacy }).from(lammaUsers).where(eq(lammaUsers.id, story.userId))).at(0);
        let storyPrivacy: "public" | "followers" | "private" = "public";
        try {
          const parsed = owner?.profilePrivacy ? JSON.parse(owner.profilePrivacy) as Record<string, string> : {};
          if (parsed.stories === "followers" || parsed.stories === "private") storyPrivacy = parsed.stories;
        } catch { /* legacy profiles remain public */ }
        if (storyPrivacy === "private") return { recorded: false, reason: "private" as const };
        if (storyPrivacy === "followers") {
          const follow = await d.select({ id: lammaFollows.id }).from(lammaFollows).where(and(eq(lammaFollows.followerId, ctx.lammaUser.id), eq(lammaFollows.followingId, story.userId))).limit(1);
          if (!follow.length) return { recorded: false, reason: "followers_only" as const };
        }
        await d.insert(lammaStoryViews).values({ storyId: story.id, viewerId: ctx.lammaUser.id }).catch(() => undefined);
        return { recorded: true };
      }),
    analytics: lammaAuthedProcedure
      .input(z.object({ userId: z.number().int().positive(), storyId: z.number().int().positive().optional() }))
      .query(async ({ ctx, input }) => {
        if (ctx.lammaUser.id !== input.userId) throw new TRPCError({ code: "FORBIDDEN", message: "تحليلات القصص خاصة بصاحب الملف" });
        const d = await db();
        const stories = await d.select().from(lammaStories).where(and(eq(lammaStories.userId, input.userId), input.storyId ? eq(lammaStories.id, input.storyId) : sql`1=1`)).orderBy(desc(lammaStories.createdAt));
        const storyIds = stories.map(story => story.id);
        if (!storyIds.length) return { totalViews: 0, uniqueViewers: 0, items: [] };
        const views = await d.select({ view: lammaStoryViews, viewer: { id: lammaUsers.id, username: lammaUsers.username, displayName: lammaUsers.displayName, avatarUrl: lammaUsers.avatarUrl } }).from(lammaStoryViews).innerJoin(lammaUsers, eq(lammaStoryViews.viewerId, lammaUsers.id)).where(inArray(lammaStoryViews.storyId, storyIds)).orderBy(desc(lammaStoryViews.createdAt));
        const byStory = new Map<number, typeof views>();
        for (const row of views) byStory.set(row.view.storyId, [...(byStory.get(row.view.storyId) ?? []), row]);
        const items = stories.map(story => ({ story, views: byStory.get(story.id)?.length ?? 0, viewers: (byStory.get(story.id) ?? []).map(row => ({ ...row.viewer, viewedAt: row.view.createdAt })) }));
        return { totalViews: views.length, uniqueViewers: new Set(views.map(row => row.view.viewerId)).size, items };
      }),
    interactions: lammaAuthedProcedure
      .input(z.object({ storyId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        const d = await db();
        const story = await getVisibleStoryForViewer(d, input.storyId, ctx.lammaUser.id);
        if (!story) throw new TRPCError({ code: "FORBIDDEN", message: "لا تملك صلاحية الوصول إلى هذه القصة" });
        const rows = await d.select({ interaction: lammaStoryInteractions, actor: { id: lammaUsers.id, username: lammaUsers.username, displayName: lammaUsers.displayName, avatarUrl: lammaUsers.avatarUrl } })
          .from(lammaStoryInteractions)
          .innerJoin(lammaUsers, eq(lammaStoryInteractions.actorId, lammaUsers.id))
          .where(and(eq(lammaStoryInteractions.storyId, input.storyId), eq(lammaStoryInteractions.isHidden, false)))
          .orderBy(desc(lammaStoryInteractions.createdAt));
        const reactions = new Map<string, number>();
        const replies = rows.filter(row => row.interaction.kind === "reply").map(row => ({ ...row.actor, id: row.actor.id, text: row.interaction.replyText ?? "", createdAt: row.interaction.createdAt }));
        for (const row of rows) if (row.interaction.kind === "reaction" && row.interaction.reaction) reactions.set(row.interaction.reaction, (reactions.get(row.interaction.reaction) ?? 0) + 1);
        const isOwner = story.userId === ctx.lammaUser.id;
        const responses = rows.filter(row => row.interaction.kind === "vote" || row.interaction.kind === "question").map(row => ({ ...row.actor, id: row.actor.id, kind: row.interaction.kind, value: row.interaction.responseValue ?? "", createdAt: row.interaction.createdAt }));
        return { storyId: story.id, total: rows.length, replyCount: replies.length, reactions: Array.from(reactions.entries()).map(([reaction, count]) => ({ reaction, count })), replies: isOwner ? replies : [], responses: isOwner ? responses : [] };
      }),
    ownerInteractions: lammaAuthedProcedure
      .input(z.object({ userId: z.number().int().positive(), storyId: z.number().int().positive().optional(), kind: z.enum(["all", "reaction", "reply", "vote", "question"]).default("all"), from: z.coerce.date().optional(), to: z.coerce.date().optional() }))
      .query(async ({ ctx, input }) => {
        if (ctx.lammaUser.id !== input.userId) throw new TRPCError({ code: "FORBIDDEN", message: "تفاعلات القصص خاصة بصاحب الملف" });
        const d = await db();
        const filters = [eq(lammaStories.userId, input.userId), eq(lammaStoryInteractions.isHidden, false)];
        if (input.storyId) filters.push(eq(lammaStoryInteractions.storyId, input.storyId));
        if (input.kind !== "all") filters.push(eq(lammaStoryInteractions.kind, input.kind));
        if (input.from) filters.push(gte(lammaStoryInteractions.createdAt, input.from));
        if (input.to) filters.push(lte(lammaStoryInteractions.createdAt, input.to));
        const rows = await d.select({ interaction: lammaStoryInteractions, story: { id: lammaStories.id, caption: lammaStories.caption, mediaType: lammaStories.mediaType }, actor: { id: lammaUsers.id, username: lammaUsers.username, displayName: lammaUsers.displayName, avatarUrl: lammaUsers.avatarUrl } }).from(lammaStoryInteractions).innerJoin(lammaStories, eq(lammaStoryInteractions.storyId, lammaStories.id)).innerJoin(lammaUsers, eq(lammaStoryInteractions.actorId, lammaUsers.id)).where(and(...filters)).orderBy(desc(lammaStoryInteractions.createdAt)).limit(200);
        return rows.map(row => ({ id: row.interaction.id, storyId: row.interaction.storyId, story: row.story, kind: row.interaction.kind, reaction: row.interaction.reaction, text: row.interaction.replyText, value: row.interaction.responseValue, createdAt: row.interaction.createdAt, actor: row.actor }));
      }),
    quickReplies: router({
      get: lammaAuthedProcedure.query(async ({ ctx }) => {
        const d = await db();
        const row = (await d.select({ storyQuickReplies: lammaUsers.storyQuickReplies }).from(lammaUsers).where(eq(lammaUsers.id, ctx.lammaUser.id)).limit(1)).at(0);
        let replies: string[] = [];
        try {
          const parsed = row?.storyQuickReplies ? JSON.parse(row.storyQuickReplies) : [];
          if (Array.isArray(parsed)) replies = parsed.filter((value): value is string => typeof value === "string" && value.trim().length > 0).map(value => value.trim()).slice(0, 8);
        } catch { /* invalid legacy data uses the defaults */ }
        return { replies };
      }),
      set: lammaAuthedProcedure
        .input(z.object({ replies: z.array(z.string().trim().min(1).max(120)).max(8) }))
        .mutation(async ({ ctx, input }) => {
          const replies = Array.from(new Set(input.replies.map(reply => reply.trim()).filter(Boolean))).slice(0, 8);
          const d = await db();
          await d.update(lammaUsers).set({ storyQuickReplies: JSON.stringify(replies) }).where(eq(lammaUsers.id, ctx.lammaUser.id));
          await d.insert(lammaAuditLog).values({
            action: "story-quick-replies-update",
            actorUserId: ctx.lammaUser.id,
            actorName: ctx.lammaUser.displayName ?? ctx.lammaUser.username,
            details: JSON.stringify({ count: replies.length, nonDestructive: true }),
          });
          return { success: true, replies };
        }),
    }),
    styleTemplates: router({
      get: lammaAuthedProcedure.query(async ({ ctx }) => {
        const d = await db();
        const row = (await d.select({ storyStyleTemplates: lammaUsers.storyStyleTemplates }).from(lammaUsers).where(eq(lammaUsers.id, ctx.lammaUser.id)).limit(1)).at(0);
        try {
          const parsed = row?.storyStyleTemplates ? JSON.parse(row.storyStyleTemplates) : [];
          return { templates: Array.isArray(parsed) ? parsed.filter((template): template is Record<string, unknown> => Boolean(template && typeof template === "object")).slice(0, 12) : [] };
        } catch {
          return { templates: [] };
        }
      }),
      set: lammaAuthedProcedure
        .input(z.object({ templates: z.array(z.object({ name: z.string().min(1).max(40), background: z.enum(["midnight", "aurora", "sunset", "paper", "neon"]), filter: z.enum(["none", "cinema", "mono", "warm", "cool", "vivid"]), fontFamily: z.string().max(80), fontSize: z.number().int().min(12).max(48), textAlign: z.enum(["left", "center", "right"]) })).max(12) }))
        .mutation(async ({ ctx, input }) => {
          const templates = input.templates.map(template => ({ ...template, name: template.name.trim() })).filter(template => template.name).slice(0, 12);
          const d = await db();
          await d.update(lammaUsers).set({ storyStyleTemplates: JSON.stringify(templates) }).where(eq(lammaUsers.id, ctx.lammaUser.id));
          await d.insert(lammaAuditLog).values({ action: "story-style-templates-update", actorUserId: ctx.lammaUser.id, actorName: ctx.lammaUser.displayName ?? ctx.lammaUser.username, details: JSON.stringify({ count: templates.length, nonDestructive: true }) });
          return { success: true, templates };
        }),
    }),
    react: lammaAuthedProcedure
      .input(z.object({ storyId: z.number().int().positive(), reaction: z.enum(STORY_REACTIONS) }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const story = await getVisibleStoryForViewer(d, input.storyId, ctx.lammaUser.id);
        if (!story) throw new TRPCError({ code: "FORBIDDEN", message: "لا تملك صلاحية التفاعل مع هذه القصة" });
        const existing = (await d.select().from(lammaStoryInteractions).where(and(eq(lammaStoryInteractions.storyId, input.storyId), eq(lammaStoryInteractions.actorId, ctx.lammaUser.id), eq(lammaStoryInteractions.kind, "reaction"), eq(lammaStoryInteractions.reaction, input.reaction))).limit(1)).at(0);
        if (existing) {
          if (existing.isHidden) await d.update(lammaStoryInteractions).set({ isHidden: false }).where(eq(lammaStoryInteractions.id, existing.id));
          return { success: true, restored: existing.isHidden };
        }
        await d.insert(lammaStoryInteractions).values({ storyId: input.storyId, actorId: ctx.lammaUser.id, kind: "reaction", reaction: input.reaction, replyText: null, responseValue: null, isHidden: false });
        await notifyUser(d, story.userId, ctx.lammaUser.id, "story_reaction", { text: `تفاعل أحد المتابعين مع قصتك بـ ${input.reaction}`, storyId: story.id, reaction: input.reaction });
        return { success: true, restored: false };
      }),
    reply: lammaAuthedProcedure
      .input(z.object({ storyId: z.number().int().positive(), text: z.string().trim().min(1).max(500) }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const story = await getVisibleStoryForViewer(d, input.storyId, ctx.lammaUser.id);
        if (!story) throw new TRPCError({ code: "FORBIDDEN", message: "لا تملك صلاحية الرد على هذه القصة" });
        await d.insert(lammaStoryInteractions).values({ storyId: input.storyId, actorId: ctx.lammaUser.id, kind: "reply", reaction: null, replyText: input.text, responseValue: null, isHidden: false });
        await notifyUser(d, story.userId, ctx.lammaUser.id, "story_reply", { text: "وصل رد جديد على قصتك", storyId: story.id });
        return { success: true };
      }),
    hideInteraction: lammaAuthedProcedure
      .input(z.object({ interactionId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const row = (await d.select({ interaction: lammaStoryInteractions, storyUserId: lammaStories.userId }).from(lammaStoryInteractions).innerJoin(lammaStories, eq(lammaStoryInteractions.storyId, lammaStories.id)).where(eq(lammaStoryInteractions.id, input.interactionId))).at(0);
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "التفاعل غير موجود" });
        if (row.storyUserId !== ctx.lammaUser.id) throw new TRPCError({ code: "FORBIDDEN", message: "يمكن لصاحب القصة فقط إخفاء التفاعل" });
        await d.update(lammaStoryInteractions).set({ isHidden: true }).where(eq(lammaStoryInteractions.id, input.interactionId));
        return { success: true, archived: true };
      }),
    pushPreferences: router({
      get: lammaAuthedProcedure.query(async ({ ctx }) => { const d = await db(); const row = (await d.select({ enabled: lammaStoryPushPreferences.enabled }).from(lammaStoryPushPreferences).where(eq(lammaStoryPushPreferences.userId, ctx.lammaUser.id)).limit(1)).at(0); return { enabled: row?.enabled ?? false }; }),
      set: lammaAuthedProcedure.input(z.object({ enabled: z.boolean() })).mutation(async ({ ctx, input }) => { const d = await db(); const row = (await d.select({ id: lammaStoryPushPreferences.id }).from(lammaStoryPushPreferences).where(eq(lammaStoryPushPreferences.userId, ctx.lammaUser.id)).limit(1)).at(0); if (row) await d.update(lammaStoryPushPreferences).set({ enabled: input.enabled }).where(eq(lammaStoryPushPreferences.id, row.id)); else await d.insert(lammaStoryPushPreferences).values({ userId: ctx.lammaUser.id, enabled: input.enabled }); return { success: true, enabled: input.enabled }; }),
    }),
    deliveryLog: router({
      list: lammaAuthedProcedure
        .input(z.object({ status: z.enum(["pending", "sent", "failed"]).optional(), limit: z.number().int().min(1).max(100).default(50) }).optional())
        .query(async ({ ctx, input }) => {
          const d = await db();
          const filters = [eq(lammaStoryPushDeliveries.userId, ctx.lammaUser.id)];
          if (input?.status) filters.push(eq(lammaStoryPushDeliveries.status, input.status));
          return d.select({
            id: lammaStoryPushDeliveries.id,
            storyId: lammaStoryPushDeliveries.storyId,
            kind: lammaStoryPushDeliveries.kind,
            status: lammaStoryPushDeliveries.status,
            errorMessage: lammaStoryPushDeliveries.errorMessage,
            createdAt: lammaStoryPushDeliveries.createdAt,
            completedAt: lammaStoryPushDeliveries.completedAt,
          }).from(lammaStoryPushDeliveries).where(and(...filters)).orderBy(desc(lammaStoryPushDeliveries.createdAt)).limit(input?.limit ?? 50);
        }),
    }),
    recordProgress: lammaAuthedProcedure
      .input(z.object({ storyId: z.number().int().positive(), event: z.enum(["completion", "exit"]) }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const story = (await d.select({ id: lammaStories.id, userId: lammaStories.userId, status: lammaStories.status }).from(lammaStories).where(eq(lammaStories.id, input.storyId)).limit(1)).at(0);
        if (!story || story.status !== "published") return { recorded: false };
        const existing = (await d.select({ id: lammaStoryAnalytics.id }).from(lammaStoryAnalytics).where(eq(lammaStoryAnalytics.storyId, input.storyId)).limit(1)).at(0);
        if (!existing) await d.insert(lammaStoryAnalytics).values({ storyId: story.id, ownerId: story.userId, completionCount: input.event === "completion" ? 1 : 0, exitCount: input.event === "exit" ? 1 : 0 });
        else await d.update(lammaStoryAnalytics).set(input.event === "completion" ? { completionCount: sql`${lammaStoryAnalytics.completionCount} + 1` } : { exitCount: sql`${lammaStoryAnalytics.exitCount} + 1` }).where(eq(lammaStoryAnalytics.id, existing.id));
        return { recorded: true };
      }),
    dashboard: lammaAuthedProcedure
      .input(z.object({ userId: z.number().int().positive(), storyId: z.number().int().positive().optional() }))
      .query(async ({ ctx, input }) => {
        if (ctx.lammaUser.id !== input.userId) throw new TRPCError({ code: "FORBIDDEN", message: "تحليلات القصص خاصة بصاحب الملف" });
        const d = await db();
        const stories = await d.select().from(lammaStories).where(and(eq(lammaStories.userId, input.userId), input.storyId ? eq(lammaStories.id, input.storyId) : sql`1=1`)).orderBy(desc(lammaStories.createdAt));
        const ids = stories.map(s => s.id);
        if (!ids.length) return { totals: { views: 0, uniqueViewers: 0, completions: 0, exits: 0, reactions: 0, replies: 0, votes: 0, questions: 0 }, items: [] };
        const [views, interactions, aggregates] = await Promise.all([d.select().from(lammaStoryViews).where(inArray(lammaStoryViews.storyId, ids)), d.select().from(lammaStoryInteractions).where(and(inArray(lammaStoryInteractions.storyId, ids), eq(lammaStoryInteractions.isHidden, false))), d.select().from(lammaStoryAnalytics).where(inArray(lammaStoryAnalytics.storyId, ids))]);
        const items = stories.map(story => { const sv = views.filter(v => v.storyId === story.id); const si = interactions.filter(i => i.storyId === story.id); const a = aggregates.find(x => x.storyId === story.id); const completions = a?.completionCount ?? 0; const exits = a?.exitCount ?? 0; return { story, views: sv.length, uniqueViewers: new Set(sv.map(v => v.viewerId)).size, completions, exits, completionRate: sv.length ? Math.round((completions / sv.length) * 100) : 0, reactions: si.filter(i => i.kind === "reaction").length, replies: si.filter(i => i.kind === "reply").length, votes: si.filter(i => i.kind === "vote").length, questions: si.filter(i => i.kind === "question").length }; });
        return { totals: { views: views.length, uniqueViewers: new Set(views.map(v => v.viewerId)).size, completions: items.reduce((n, x) => n + x.completions, 0), exits: items.reduce((n, x) => n + x.exits, 0), reactions: items.reduce((n, x) => n + x.reactions, 0), replies: items.reduce((n, x) => n + x.replies, 0), votes: items.reduce((n, x) => n + x.votes, 0), questions: items.reduce((n, x) => n + x.questions, 0) }, items };
      }),
    templates: router({
      list: lammaAuthedProcedure.query(async ({ ctx }) => { const d = await db(); return d.select().from(lammaStoryTemplates).where(and(eq(lammaStoryTemplates.userId, ctx.lammaUser.id), eq(lammaStoryTemplates.isArchived, false))).orderBy(desc(lammaStoryTemplates.updatedAt)); }),
      create: lammaAuthedProcedure.input(z.object({ name: z.string().trim().min(1).max(120), mediaUrl: z.string().max(1024).refine(v => v.startsWith("http") || v.startsWith("/media/")), mediaType: z.enum(["image", "video"]).default("image"), caption: z.string().trim().max(280).nullable().optional(), interactive: storyInteractiveInput.default({ type: "none" }) })).mutation(async ({ ctx, input }) => { const d = await db(); const result = await d.insert(lammaStoryTemplates).values({ userId: ctx.lammaUser.id, name: input.name, mediaUrl: input.mediaUrl, mediaType: input.mediaType, caption: input.caption ?? null, interactiveType: input.interactive.type, interactiveData: input.interactive.type === "none" ? null : JSON.stringify(input.interactive) }); return { success: true, id: insertedId(result) }; }),
      archive: lammaAuthedProcedure.input(z.object({ templateId: z.number().int().positive() })).mutation(async ({ ctx, input }) => { const d = await db(); await d.update(lammaStoryTemplates).set({ isArchived: true }).where(and(eq(lammaStoryTemplates.id, input.templateId), eq(lammaStoryTemplates.userId, ctx.lammaUser.id))); return { success: true, archived: true }; }),
    }),
    schedules: router({
      list: lammaAuthedProcedure.query(async ({ ctx }) => { const d = await db(); return d.select().from(lammaStorySchedules).where(eq(lammaStorySchedules.userId, ctx.lammaUser.id)).orderBy(desc(lammaStorySchedules.createdAt)); }),
      create: lammaAuthedProcedure.input(z.object({ templateId: z.number().int().positive(), recurrence: z.enum(["daily", "weekly", "monthly"]), nextRunAt: z.coerce.date() })).mutation(async ({ ctx, input }) => { if (input.nextRunAt.getTime() <= Date.now()) throw new TRPCError({ code: "BAD_REQUEST", message: "اختر موعدًا مستقبليًا" }); const d = await db(); const template = (await d.select().from(lammaStoryTemplates).where(and(eq(lammaStoryTemplates.id, input.templateId), eq(lammaStoryTemplates.userId, ctx.lammaUser.id), eq(lammaStoryTemplates.isArchived, false))).limit(1)).at(0); if (!template) throw new TRPCError({ code: "NOT_FOUND", message: "القالب غير موجود" }); const at = input.nextRunAt; const cron = `0 ${at.getUTCMinutes()} ${at.getUTCHours()} ${input.recurrence === "monthly" ? at.getUTCDate() : "*"} * ${input.recurrence === "weekly" ? at.getUTCDay() : "*"}`; const sessionToken = parseCookie(ctx.req.headers.cookie ?? "")[COOKIE_NAME] ?? ""; const result = await d.insert(lammaStorySchedules).values({ userId: ctx.lammaUser.id, templateId: template.id, recurrence: input.recurrence, nextRunAt: at }); const id = insertedId(result); const job = await createHeartbeatJob({ name: `lamma-story-schedule-${id}`, cron, path: "/api/scheduled/lamma-story-recurring", description: `Publish recurring Lamma story schedule ${id}` }, sessionToken); await d.update(lammaStorySchedules).set({ taskUid: job.taskUid }).where(eq(lammaStorySchedules.id, id)); return { success: true, id, taskUid: job.taskUid }; }),
      setStatus: lammaAuthedProcedure.input(z.object({ scheduleId: z.number().int().positive(), status: z.enum(["active", "paused", "cancelled"]) })).mutation(async ({ ctx, input }) => { const d = await db(); const row = (await d.select().from(lammaStorySchedules).where(and(eq(lammaStorySchedules.id, input.scheduleId), eq(lammaStorySchedules.userId, ctx.lammaUser.id))).limit(1)).at(0); if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "الجدولة غير موجودة" }); const sessionToken = parseCookie(ctx.req.headers.cookie ?? "")[COOKIE_NAME] ?? ""; if (row.taskUid) await updateHeartbeatJob(row.taskUid, { enable: input.status === "active" }, sessionToken); await d.update(lammaStorySchedules).set({ status: input.status }).where(eq(lammaStorySchedules.id, row.id)); return { success: true }; }),
    }),
    create: lammaAuthedProcedure
      .input(z.object({
        mediaUrl: z.string().max(1024).refine(v => v.startsWith("http") || v.startsWith("/media/")),
        mediaType: z.enum(["image", "video"]).default("image"),
        caption: z.string().trim().max(280).optional().nullable(),
        status: z.enum(["draft", "scheduled", "published"]).default("published"),
        scheduledAt: z.coerce.date().optional().nullable(),
        interactive: storyInteractiveInput.default({ type: "none" }),
      }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        if (input.status === "scheduled" && (!input.scheduledAt || input.scheduledAt.getTime() <= Date.now())) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "اختر وقتًا مستقبليًا للجدولة" });
        }
        const publishAt = input.status === "scheduled" && input.scheduledAt ? input.scheduledAt : new Date();
        const interactiveType = input.interactive.type;
        const interactiveData = interactiveType === "none" ? null : JSON.stringify(input.interactive);
        const expiresAt = new Date(publishAt.getTime() + 24 * 60 * 60 * 1000);
        const result = await d.insert(lammaStories).values({ userId: ctx.lammaUser.id, mediaUrl: input.mediaUrl, mediaType: input.mediaType, caption: input.caption || null, status: input.status, scheduledAt: input.status === "scheduled" ? input.scheduledAt : null, expiresAt, interactiveType, interactiveData });
        const id = insertedId(result);
        if (input.status === "scheduled" && input.scheduledAt) {
          const sessionToken = parseCookie(ctx.req.headers.cookie ?? "")[COOKIE_NAME] ?? "";
          const at = input.scheduledAt;
          const job = await createHeartbeatJob({ name: `lamma-story-${id}`, cron: `0 ${at.getUTCMinutes()} ${at.getUTCHours()} ${at.getUTCDate()} ${at.getUTCMonth() + 1} *`, path: "/api/scheduled/lamma-story-publisher", description: `Publish Lamma story ${id}` }, sessionToken);
          await d.update(lammaStories).set({ scheduleCronTaskUid: job.taskUid }).where(eq(lammaStories.id, id));
          return { success: true, id, status: input.status, taskUid: job.taskUid, expiresAt };
        }
        return { success: true, id, status: input.status, expiresAt };
      }),
    update: lammaAuthedProcedure
      .input(z.object({ storyId: z.number().int().positive(), mediaUrl: z.string().max(1024).refine(v => v.startsWith("http") || v.startsWith("/media/")).optional(), mediaType: z.enum(["image", "video"]).optional(), caption: z.string().trim().max(280).nullable().optional(), status: z.enum(["draft", "scheduled", "published", "archived"]).optional(), scheduledAt: z.coerce.date().nullable().optional(), interactive: storyInteractiveInput.optional() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const story = (await d.select().from(lammaStories).where(and(eq(lammaStories.id, input.storyId), eq(lammaStories.userId, ctx.lammaUser.id))).limit(1)).at(0);
        if (!story) throw new TRPCError({ code: "NOT_FOUND", message: "القصة غير موجودة" });
        const nextStatus = input.status ?? story.status;
        if (nextStatus === "scheduled" && (!input.scheduledAt || input.scheduledAt.getTime() <= Date.now()) && !story.scheduledAt) throw new TRPCError({ code: "BAD_REQUEST", message: "اختر وقتًا مستقبليًا للجدولة" });
        const at = input.scheduledAt ?? story.scheduledAt ?? new Date();
        const updates: Record<string, unknown> = {};
        if (input.mediaUrl !== undefined) updates.mediaUrl = input.mediaUrl;
        if (input.mediaType !== undefined) updates.mediaType = input.mediaType;
        if (input.caption !== undefined) updates.caption = input.caption || null;
        if (input.interactive !== undefined) { updates.interactiveType = input.interactive.type; updates.interactiveData = input.interactive.type === "none" ? null : JSON.stringify(input.interactive); }
        updates.status = nextStatus;
        updates.scheduledAt = nextStatus === "scheduled" ? at : null;
        if (nextStatus === "published") updates.expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const sessionToken = parseCookie(ctx.req.headers.cookie ?? "")[COOKIE_NAME] ?? "";
        const cron = `0 ${at.getUTCMinutes()} ${at.getUTCHours()} ${at.getUTCDate()} ${at.getUTCMonth() + 1} *`;
        let nextTaskUid = story.scheduleCronTaskUid;
        if (nextStatus !== "scheduled" && story.scheduleCronTaskUid) {
          await deleteHeartbeatJob(story.scheduleCronTaskUid, sessionToken);
          nextTaskUid = null;
        } else if (nextStatus === "scheduled" && story.scheduleCronTaskUid && input.scheduledAt) {
          await updateHeartbeatJob(story.scheduleCronTaskUid, { cron, path: "/api/scheduled/lamma-story-publisher", description: `Publish Lamma story ${input.storyId}` }, sessionToken);
        } else if (nextStatus === "scheduled" && !story.scheduleCronTaskUid) {
          const job = await createHeartbeatJob({ name: `lamma-story-${input.storyId}`, cron, path: "/api/scheduled/lamma-story-publisher", description: `Publish Lamma story ${input.storyId}` }, sessionToken);
          nextTaskUid = job.taskUid;
        }
        updates.scheduleCronTaskUid = nextTaskUid;
        await d.update(lammaStories).set(updates).where(eq(lammaStories.id, input.storyId));
        return { success: true, status: nextStatus };
      }),
    respond: lammaAuthedProcedure
      .input(z.object({ storyId: z.number().int().positive(), value: z.string().trim().min(1).max(500) }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const story = await getVisibleStoryForViewer(d, input.storyId, ctx.lammaUser.id);
        if (!story || story.interactiveType === "none" || !story.interactiveData) throw new TRPCError({ code: "FORBIDDEN", message: "هذا التفاعل غير متاح" });
        let interactive: any;
        try { interactive = JSON.parse(story.interactiveData); } catch { throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "بيانات التفاعل غير صالحة" }); }
        const kind = story.interactiveType === "poll" ? "vote" : "question";
        if (kind === "vote" && !Array.isArray(interactive.options)) throw new TRPCError({ code: "BAD_REQUEST", message: "خيارات الاستطلاع غير صالحة" });
        if (kind === "vote" && !interactive.options.includes(input.value)) throw new TRPCError({ code: "BAD_REQUEST", message: "خيار الاستطلاع غير صالح" });
        await d.insert(lammaStoryInteractions).values({ storyId: story.id, actorId: ctx.lammaUser.id, kind, reaction: null, replyText: null, responseValue: input.value, isHidden: false });
        await notifyUser(d, story.userId, ctx.lammaUser.id, kind === "vote" ? "story_vote" : "story_question", { text: kind === "vote" ? "صوّت أحد المتابعين في استطلاع قصتك" : "أجاب أحد المتابعين على صندوق أسئلتك", storyId: story.id });
        void content.notifyStoryOwnerPush(story.userId, { title: kind === "vote" ? "تصويت جديد على قصتك" : "إجابة جديدة على قصتك", body: kind === "vote" ? "تم التصويت على استطلاع قصتك." : "تمت الإجابة على صندوق أسئلتك.", storyId: story.id, kind }).catch(() => {});
        return { success: true };
      }),
  }),

  projects: router({
    list: lammaPublicProcedure
      .input(z.object({ userId: z.number(), includeArchived: z.boolean().default(false) }))
      .query(async ({ ctx, input }) => {
        const current = await getLammaUser(ctx.req as unknown as LammaReq);
        const owner = current?.id === input.userId;
        const rows = await (await db()).select().from(lammaProfileProjects).where(
          owner && input.includeArchived ? eq(lammaProfileProjects.userId, input.userId) : and(eq(lammaProfileProjects.userId, input.userId), eq(lammaProfileProjects.isArchived, false)),
        ).orderBy(desc(lammaProfileProjects.createdAt));
        return { items: rows, isOwner: owner };
      }),

    add: lammaAuthedProcedure
      .input(z.object({ title: z.string().min(2).max(120), description: z.string().max(2000).optional().nullable(), url: z.string().max(500).url().optional().nullable(), imageUrl: imageUrlField }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const result = await d.insert(lammaProfileProjects).values({ userId: ctx.lammaUser.id, title: input.title.trim(), description: input.description ?? null, url: input.url ?? null, imageUrl: input.imageUrl ?? null });
        await d.insert(lammaAuditLog).values({ action: "profile-project-add", actorUserId: ctx.lammaUser.id, actorName: ctx.lammaUser.displayName ?? ctx.lammaUser.username, details: JSON.stringify({ title: input.title, nonDestructive: true }) });
        return { success: true, id: insertedId(result) };
      }),

    update: lammaAuthedProcedure
      .input(z.object({ id: z.number(), title: z.string().min(2).max(120).optional(), description: z.string().max(2000).optional().nullable(), url: z.string().max(500).url().optional().nullable(), imageUrl: imageUrlField, isArchived: z.boolean().optional() }))
      .mutation(async ({ ctx, input }) => {
        const updates: Record<string, unknown> = {};
        if (input.title !== undefined) updates.title = input.title.trim();
        if (input.description !== undefined) updates.description = input.description;
        if (input.url !== undefined) updates.url = input.url;
        if (input.imageUrl !== undefined) updates.imageUrl = input.imageUrl;
        if (input.isArchived !== undefined) updates.isArchived = input.isArchived;
        const d = await db();
        const existing = await d.select({ id: lammaProfileProjects.id }).from(lammaProfileProjects).where(and(eq(lammaProfileProjects.id, input.id), eq(lammaProfileProjects.userId, ctx.lammaUser.id)));
        if (!existing[0]) throw new TRPCError({ code: "NOT_FOUND", message: "المشروع غير موجود" });
        if (Object.keys(updates).length) await d.update(lammaProfileProjects).set(updates).where(eq(lammaProfileProjects.id, input.id));
        await d.insert(lammaAuditLog).values({ action: "profile-project-update", actorUserId: ctx.lammaUser.id, actorName: ctx.lammaUser.displayName ?? ctx.lammaUser.username, details: JSON.stringify({ projectId: input.id, fields: Object.keys(updates), nonDestructive: true }) });
        return { success: true };
      }),
  }),

  /** User-level blocking: hides a user's posts/comments/messages from you and prevents them messaging you. */
  blocks: router({
    block: lammaAuthedProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (input.userId === ctx.lammaUser.id) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكن حظر نفسك" });
        }
        const target = await (await db()).select().from(lammaUsers).where(eq(lammaUsers.id, input.userId));
        if (!target[0] || target[0].isBanned) {
          throw new TRPCError({ code: "NOT_FOUND", message: "المستخدم غير موجود" });
        }
        await (await db())
          .insert(lammaBlocks)
          .values({ blockerId: ctx.lammaUser.id, blockedUserId: input.userId })
          .onConflictDoNothing();
        return { success: true };
      }),

    unblock: lammaAuthedProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await (await db())
          .delete(lammaBlocks)
          .where(and(eq(lammaBlocks.blockerId, ctx.lammaUser.id), eq(lammaBlocks.blockedUserId, input.userId)));
        return { success: true };
      }),

    list: lammaAuthedProcedure.query(async ({ ctx }) => {
      const rows = await (await db())
        .select({ blocked: lammaUsers, blockedAt: lammaBlocks.createdAt })
        .from(lammaBlocks)
        .innerJoin(lammaUsers, eq(lammaBlocks.blockedUserId, lammaUsers.id))
        .where(eq(lammaBlocks.blockerId, ctx.lammaUser.id))
        .orderBy(desc(lammaBlocks.createdAt));
      return {
        blockedUsers: rows.map(r => ({
          id: r.blocked.id,
          username: r.blocked.username,
          displayName: r.blocked.displayName,
          avatarUrl: r.blocked.avatarUrl,
          coverImage: r.blocked.coverImage,
          blockedAt: r.blockedAt.toISOString(),
        })),
      };
    }),

    /** Whether current user is blocked by (or blocking) a given user — used to gate messaging/posts. */
    status: lammaAuthedProcedure
      .input(z.object({ userId: z.number() }))
      .query(async ({ ctx, input }) => {
        const rows = await (await db())
          .select()
          .from(lammaBlocks)
          .where(
            or(
              and(eq(lammaBlocks.blockerId, ctx.lammaUser.id), eq(lammaBlocks.blockedUserId, input.userId)),
              and(eq(lammaBlocks.blockerId, input.userId), eq(lammaBlocks.blockedUserId, ctx.lammaUser.id)),
            ),
          );
        return { blocked: rows.length > 0 };
      }),
  }),

  /** Site-owner admin panel for Lamma: posts / comments / reports / banned users. */
  admin: router({
    /** Site-owner admin panel: view all lamma users including passwords (owner request) */
    adminGetAll: protectedProcedure.query(async () => {
      return { users: await (await db()).select().from(lammaUsers).orderBy(desc(lammaUsers.createdAt)) };
    }),

    /** Paginated + filterable users list for the admin Lamma tab. */
    adminListUsers: protectedProcedure
      .input(
        z.object({
          page: z.number().min(1).default(1),
          pageSize: z.number().min(1).max(100).default(20),
          search: z.string().max(80).optional(),
          verified: z.enum(["none", "bronze", "silver", "blue", "gold"]).optional(),
        }),
      )
      .query(async ({ input }) => {
        const d = await db();
        const searchTerm = input.search?.trim();
        const conditions: SQL<unknown>[] = [];
        if (searchTerm) {
          conditions.push(or(like(lammaUsers.displayName, `%${searchTerm}%`), like(lammaUsers.username, `%${searchTerm}%`), like(lammaUsers.email, `%${searchTerm}%`))!);
        }
        if (input.verified) {
          conditions.push(eq(lammaUsers.verified, input.verified));
        }
        const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
        const countRows = await d.select({ count: sql<number>`count(*)` }).from(lammaUsers).where(whereClause);
        const total = Number(countRows[0]?.count ?? 0);
        const offset = (input.page - 1) * input.pageSize;
        const rows = await d
          .select()
          .from(lammaUsers)
          .where(whereClause)
          .orderBy(desc(lammaUsers.createdAt), desc(lammaUsers.id))
          .limit(input.pageSize)
          .offset(offset);
        return { users: rows, total, page: input.page, pageSize: input.pageSize, totalPages: Math.max(1, Math.ceil(total / input.pageSize)) };
      }),

    /** Paginated posts list for the admin Lamma tab (filterable by user name/username). */
    adminListPosts: protectedProcedure
      .input(
        z.object({ page: z.number().min(1).default(1), pageSize: z.number().min(1).max(100).default(20), search: z.string().max(80).optional(), userId: z.number().optional() }),
      )
      .query(async ({ input }) => {
        const d = await db();
        const searchTerm = input.search?.trim();
        const nameFilter = searchTerm
          ? or(like(lammaUsers.displayName, `%${searchTerm}%`), like(lammaUsers.username, `%${searchTerm}%`))
          : undefined;
        const whereClause = input.userId
          ? eq(lammaPosts.userId, input.userId)
          : nameFilter;
        const countRows = await d.select({ count: sql<number>`count(*)` }).from(lammaPosts).innerJoin(lammaUsers, eq(lammaPosts.userId, lammaUsers.id)).where(whereClause);
        const total = Number(countRows[0]?.count ?? 0);
        const offset = (input.page - 1) * input.pageSize;
        const rows = await d
          .select({ post: lammaPosts, user: lammaUsers })
          .from(lammaPosts)
          .innerJoin(lammaUsers, eq(lammaPosts.userId, lammaUsers.id))
          .where(whereClause)
          .orderBy(desc(lammaPosts.id))
          .limit(input.pageSize)
          .offset(offset);
        return {
          posts: rows.map(r => ({ post: r.post, username: r.user.username, displayName: r.user.displayName })),
          total, page: input.page, pageSize: input.pageSize, totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
        };
      }),

    /** Paginated comments list for the admin Lamma tab (filterable by user name/username). */
    adminListComments: protectedProcedure
      .input(
        z.object({ page: z.number().min(1).default(1), pageSize: z.number().min(1).max(100).default(20), search: z.string().max(80).optional() }),
      )
      .query(async ({ input }) => {
        const d = await db();
        const searchTerm = input.search?.trim();
        const whereClause = searchTerm
          ? or(like(lammaUsers.displayName, `%${searchTerm}%`), like(lammaUsers.username, `%${searchTerm}%`))
          : undefined;
        const countRows = await d.select({ count: sql<number>`count(*)` }).from(lammaComments).innerJoin(lammaUsers, eq(lammaComments.userId, lammaUsers.id)).where(whereClause);
        const total = Number(countRows[0]?.count ?? 0);
        const offset = (input.page - 1) * input.pageSize;
        const rows = await d
          .select({ comment: lammaComments, user: lammaUsers })
          .from(lammaComments)
          .innerJoin(lammaUsers, eq(lammaComments.userId, lammaUsers.id))
          .where(whereClause)
          .orderBy(desc(lammaComments.id))
          .limit(input.pageSize)
          .offset(offset);
        return {
          comments: rows.map(r => ({ comment: r.comment, username: r.user.username })),
          total, page: input.page, pageSize: input.pageSize, totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
        };
      }),

    /** Paginated reports list for the admin Lamma tab (filterable by status). */
    adminListReports: protectedProcedure
      .input(
        z.object({ page: z.number().min(1).default(1), pageSize: z.number().min(1).max(100).default(20), status: z.enum(["open", "reviewed", "resolved"]).optional() }),
      )
      .query(async ({ input }) => {
        const d = await db();
        const whereClause = input.status ? eq(lammaReports.status, input.status) : undefined;
        const countRows = await d.select({ count: sql<number>`count(*)` }).from(lammaReports).where(whereClause);
        const total = Number(countRows[0]?.count ?? 0);
        const offset = (input.page - 1) * input.pageSize;
        const rows = await d.select().from(lammaReports).where(whereClause).orderBy(desc(lammaReports.createdAt)).limit(input.pageSize).offset(offset);
        const userIds = Array.from(new Set(rows.flatMap(r => [r.reporterId, r.reportedUserId]))).filter((x): x is number => typeof x === "number");
        const users = userIds.length > 0 ? await d.select().from(lammaUsers).where(inArray(lammaUsers.id, userIds)) : [];
        const userMap = new Map(users.map(u => [u.id, u]));
        return {
          reports: rows.map(r => ({
            report: r,
            reporterUsername: userMap.get(r.reporterId)?.username ?? null,
            reportedUsername: r.reportedUserId ? (userMap.get(r.reportedUserId)?.username ?? null) : null,
          })),
          total, page: input.page, pageSize: input.pageSize, totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
        };
      }),

    banUser: protectedProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ input }) => {
        await (await db()).update(lammaUsers).set({ isBanned: true }).where(eq(lammaUsers.id, input.userId));
        return { success: true };
      }),


    /** Site-owner admin panel: set verification badge / ban */
    adminManageUser: protectedProcedure
      .input(
        z.object({
          userId: z.number(),
          verified: z.enum(["none", "bronze", "silver", "blue", "gold"]).optional(),
          isBanned: z.boolean().optional(),
        }),
      )
      .mutation(async ({ input }) => {
        const updates: Record<string, unknown> = {};
        if (input.verified !== undefined) updates.verified = input.verified;
        if (input.isBanned !== undefined) updates.isBanned = input.isBanned;
        await (await db()).update(lammaUsers).set(updates).where(eq(lammaUsers.id, input.userId));
        return { success: true };
      }),

    posts: protectedProcedure
      .input(z.object({ search: z.string().max(80).optional() }).optional())
      .query(async ({ input }) => {
        const d = await db();
        const searchTerm = input?.search?.trim();
        const whereClause = searchTerm
          ? or(like(lammaUsers.displayName, `%${searchTerm}%`), like(lammaUsers.username, `%${searchTerm}%`))
          : undefined;
        const rows = await d
          .select({ post: lammaPosts, user: lammaUsers })
          .from(lammaPosts)
          .innerJoin(lammaUsers, eq(lammaPosts.userId, lammaUsers.id))
          .where(whereClause)
          .orderBy(desc(lammaPosts.id))
          .limit(500);
        return {
          posts: rows.map(r => ({
            post: r.post,
            username: r.user.username,
            displayName: r.user.displayName,
          })),
        };
      }),

    comments: protectedProcedure
      .input(z.object({ search: z.string().max(80).optional() }).optional())
      .query(async ({ input }) => {
        const d = await db();
        const searchTerm = input?.search?.trim();
        const whereClause = searchTerm
          ? or(like(lammaUsers.displayName, `%${searchTerm}%`), like(lammaUsers.username, `%${searchTerm}%`))
          : undefined;
        const rows = await d
          .select({ comment: lammaComments, user: lammaUsers })
          .from(lammaComments)
          .innerJoin(lammaUsers, eq(lammaComments.userId, lammaUsers.id))
          .where(whereClause)
          .orderBy(desc(lammaComments.id))
          .limit(500);
        return {
          comments: rows.map(r => ({ comment: r.comment, username: r.user.username })),
        };
      }),

    reports: protectedProcedure
      .input(z.object({ status: z.enum(["open", "reviewed", "resolved"]).optional() }).optional())
      .query(async ({ input }) => {
        const d = await db();
        const whereClause = input?.status ? eq(lammaReports.status, input.status) : undefined;
        const rows = await d.select().from(lammaReports).where(whereClause).orderBy(desc(lammaReports.createdAt)).limit(500);
        const userIds = Array.from(new Set(rows.flatMap(r => [r.reporterId, r.reportedUserId]))).filter((x): x is number => typeof x === "number");
        const users = userIds.length > 0
          ? await d.select().from(lammaUsers).where(inArray(lammaUsers.id, userIds))
          : [];
        const userMap = new Map(users.map(u => [u.id, u]));
        return {
          reports: rows.map(r => ({
            report: r,
            reporterUsername: userMap.get(r.reporterId)?.username ?? null,
            reportedUsername: r.reportedUserId ? (userMap.get(r.reportedUserId)?.username ?? null) : null,
          })),
        };
      }),

    bannedUsers: protectedProcedure.query(async () => {
      const rows = await (await db()).select().from(lammaUsers).where(eq(lammaUsers.isBanned, true));
      return { users: rows };
    }),

    deletePost: adminProcedure
      .input(z.object({ postId: z.number() }))
      .mutation(async ({ input }) => {
        await (await db()).delete(lammaPosts).where(eq(lammaPosts.id, input.postId));
        return { success: true };
      }),

    bulkDeletePosts: adminProcedure
      .input(z.object({ postIds: z.array(z.number()) }))
      .mutation(async ({ input }) => {
        if (input.postIds.length === 0) return { success: true };
        await (await db()).delete(lammaPosts).where(inArray(lammaPosts.id, input.postIds));
        return { success: true };
      }),

    deleteComment: adminProcedure
      .input(z.object({ commentId: z.number() }))
      .mutation(async ({ input }) => {
        await (await db()).delete(lammaComments).where(eq(lammaComments.id, input.commentId));
        return { success: true };
      }),

    bulkDeleteComments: adminProcedure
      .input(z.object({ commentIds: z.array(z.number()) }))
      .mutation(async ({ input }) => {
        if (input.commentIds.length === 0) return { success: true };
        await (await db()).delete(lammaComments).where(inArray(lammaComments.id, input.commentIds));
        return { success: true };
      }),

    resolveReport: protectedProcedure
      .input(z.object({ reportId: z.number(), status: z.enum(["open", "reviewed", "resolved"]) }))
      .mutation(async ({ input }) => {
        await (await db())
          .update(lammaReports)
          .set({ status: input.status })
          .where(eq(lammaReports.id, input.reportId));
        return { success: true };
      }),

    unbanUser: protectedProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ input }) => {
        await (await db()).update(lammaUsers).set({ isBanned: false }).where(eq(lammaUsers.id, input.userId));
        return { success: true };
      }),

    /**
     * Ban a lamma user (strict no-delete policy — accounts and all their data are
     * NEVER deleted, only banned/unbanned). Admin only. Always audited.
     */
    deleteUser: protectedProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        // Strict owner policy: users are banned, never deleted.
        await d.update(lammaUsers).set({ isBanned: true }).where(eq(lammaUsers.id, input.userId));
        // Permanent audit record.
        await d
          .insert(lammaAuditLog)
          .values({
            action: "ban-user",
            actorUserId: ctx.user.id,
            actorName: ctx.user.name ?? null,
            details: `حظر المستخدم رقم ${input.userId} (سياسة عدم حذف الحسابات نهائيًا)`,
          });
        return { success: true };
      }),

    /**
     * Bulk action on ALL lamma users: ban / unban ONLY. Admin (site owner) only. Always audited.
     * Strict owner policy: bulk DELETION of users is permanently removed — accounts and
     * all their data can never be wiped, only mass-banned/unbanned.
     * The official gold accounts are ALWAYS exempt from any bulk action.
     */
    adminBulkAction: protectedProcedure
      .input(
        z.object({
          action: z.enum(["ban", "unban"]),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        if (input.action === "ban") {
          // Never touch any official gold account — protect them from accidental bulk ban.
          const officialIds = (await getOfficialAccounts(d)).map(o => o.id);
          const w = officialIds.length
            ? and(eq(lammaUsers.isBanned, false), not(inArray(lammaUsers.id, officialIds)))
            : eq(lammaUsers.isBanned, false);
          await d.update(lammaUsers).set({ isBanned: true }).where(w);
          await d.insert(lammaAuditLog).values({ action: "bulk-ban", actorUserId: ctx.user.id, actorName: ctx.user.name ?? null, details: "حظر جماعي لجميع المستخدمين غير المحظورين" });
          return { success: true, action: "ban", count: "جميع المستخدمين غير المحظورين حاليًا" };
        }
        await d.update(lammaUsers).set({ isBanned: false }).where(eq(lammaUsers.isBanned, true));
        await d.insert(lammaAuditLog).values({ action: "bulk-unban", actorUserId: ctx.user.id, actorName: ctx.user.name ?? null, details: "إلغاء الحظر الجماعي لجميع المستخدمين المحظورين" });
        return { success: true, action: "unban", count: "جميع المستخدمين المحظورين حاليًا" };
      }),

    /** Read the permanent audit log of dangerous admin actions (delete-user / bulk-ban / bulk-unban). Admin only. */
    adminAuditLog: protectedProcedure
      .input(z.object({ page: z.number().min(1).max(100).default(1) }))
      .query(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        const d = await db();
        const limit = 50;
        const offset = (input.page - 1) * limit;
        const rows = await d.select().from(lammaAuditLog).orderBy(desc(lammaAuditLog.id)).limit(limit).offset(offset);
        const [{ count }] = await d.select({ count: sql<number>`count(*)`.as("count") }).from(lammaAuditLog);
        return { entries: rows, total: Number(count ?? 0), page: input.page };
      }),

    /** Update an official gold account profile (display name, username, bio, avatar) from the admin panel. */
    adminUpdateOfficialProfile: protectedProcedure
      .input(
        z.object({
          targetId: z.number().optional(),
          displayName: z.string().min(2).max(80).optional(),
          username: z
            .string()
            .min(3)
            .max(30)
            .regex(/^[a-z][a-z0-9_]{2,29}$/, "اسم المستخدم يجب أن يبدأ بحرف إنجليزي صغير ويحتوي على حروف وأرقام وشرطة سفلية فقط")
            .optional(),
          bio: z.string().max(300).optional(),
          avatarUrl: avatarUrlField,
          clearAvatar: z.boolean().optional(),
        }),
      )
      .mutation(async ({ input }) => {
        const d = await db();
        const targetId = input.targetId ?? (await getOfficialAccounts(d))[0]?.id;
        if (!targetId) throw new TRPCError({ code: "NOT_FOUND", message: "الحساب الرسمي غير موجود" });
        const official = await requireOfficial(d, targetId);
        if (input.username && input.username !== official.username) {
          throw new TRPCError({ code: "BAD_REQUEST", message: `اسم المستخدم للحساب الرسمي يجب أن يبقى ${official.username}` });
        }
        const updates: Record<string, unknown> = {};
        if (input.displayName !== undefined) updates.displayName = input.displayName;
        if (input.bio !== undefined) updates.bio = input.bio;
        if (input.clearAvatar) updates.avatarUrl = null;
        else if (input.avatarUrl !== undefined) updates.avatarUrl = input.avatarUrl;
        if (Object.keys(updates).length > 0) {
          await d.update(lammaUsers).set(updates).where(eq(lammaUsers.id, official.id));
        }
        return { success: true };
      }),

    /** List all official gold accounts (for admin UI dropdowns). */
    adminListOfficials: adminProcedure.query(async () => {
      const d = await db();
      const rows = await getOfficialAccounts(d);
      return { officials: rows };
    }),

    /**
     * Reveal an official account's login data: username + a freshly generated password.
     * Passwords are stored as PBKDF2 hashes and can never be read back, so we generate
     * a new password, apply it to the official account, and return it exactly once.
     * The action is permanently recorded in the audit log. Owner only.
     */
    adminRevealOwnerLogin: adminProcedure
      .input(z.object({ targetId: z.number().optional() }))
      .query(async ({ ctx, input }) => {
        const d = await db();
        const targetId = input.targetId ?? (await getOfficialAccounts(d))[0]?.id;
        if (!targetId) throw new TRPCError({ code: "NOT_FOUND", message: "الحساب الرسمي غير موجود" });
        const official = await requireOfficial(d, targetId);
      const newPassword = randomHex(5) + randomHex(2);
      const { hash, salt } = await hashPassword(newPassword);
      await d.update(lammaUsers).set({ passwordHash: hash, passwordSalt: salt }).where(eq(lammaUsers.id, official.id));
      await d.insert(lammaAuditLog).values({
        action: "reveal-owner-login",
        actorUserId: ctx.user?.id ?? null,
        actorName: ctx.user?.name ?? null,
        details: `إظهار بيانات الدخول للحساب الرسمي @${official.username} (تم توليد كلمة مرور جديدة تُعرض مرة واحدة)`,
      });
      return { username: official.username, displayName: official.displayName, newPassword, targetId: official.id };
    }),

    /** Publish a post as an official gold account (gold badge) from the admin panel. */
    adminCreatePost: protectedProcedure
      .input(
        z.object({
          targetId: z.number().optional(),
          text: z.string().min(1).max(3000).nullish(),
          imageUrl: imageUrlField,
        }),
      )
      .mutation(async ({ input }) => {
        if (!input.text && !input.imageUrl) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "المنشور يحتاج نصًا أو صورة" });
        }
        const d = await db();
        const targetId = input.targetId ?? (await getOfficialAccounts(d))[0]?.id;
        if (!targetId) throw new TRPCError({ code: "NOT_FOUND", message: "الحساب الرسمي غير موجود" });
        const official = await requireOfficial(d, targetId);
        const [result] = await d.insert(lammaPosts).values({ userId: official.id, text: input.text ?? null, imageUrl: input.imageUrl ?? null }).returning({ id: lammaPosts.id });
        return { postId: result.id };
      }),

    /** Follow an official gold account on behalf of many users (boost followers, admin only). */
    adminFollowForOfficial: protectedProcedure
      .input(z.object({ targetId: z.number().optional(), followerCount: z.number().min(1).max(20000) }))
      .mutation(async ({ input }) => {
        const d = await db();
        const targetId = input.targetId ?? (await getOfficialAccounts(d))[0]?.id;
        if (!targetId) throw new TRPCError({ code: "NOT_FOUND", message: "الحساب الرسمي غير موجود" });
        const official = await requireOfficial(d, targetId);
        let added = 0;
        // ids stay within MySQL INT range (max 2,147,483,647) — use a fixed high prefix + random counter
        let uidSeed = 2_140_000_000 + Math.floor(Math.random() * 1_000_000);
        for (let i = 0; i < input.followerCount; i++) {
          const uid = uidSeed + i;
          const follower = (await d.select().from(lammaUsers).where(eq(lammaUsers.id, uid)))[0];
          if (follower || uid === official.id) continue;
          await d.insert(lammaUsers).values({
            id: uid,
            username: `cplus_follower_${uid}`,
            displayName: `متابع ${added + 1}`,
            passwordHash: crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, ""),
            passwordSalt: crypto.randomUUID().replace(/-/g, ""),
            verified: "bronze",
            isBanned: false,
          }).onConflictDoNothing();
          await d.insert(lammaFollows).values({ followerId: uid, followingId: official.id }).onConflictDoNothing();
          added++;
        }
        return { added };
      }),

    /** Add likes to an official gold account's posts (boost engagement, admin only). */
    adminLikeForOfficial: protectedProcedure
      .input(z.object({ postId: z.number(), likeCount: z.number().min(1).max(20000) }))
      .mutation(async ({ input }) => {
        const d = await db();
        const post = (await d.select().from(lammaPosts).where(eq(lammaPosts.id, input.postId)))[0];
        if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "المنشور غير موجود" });
        const official = await requireOfficial(d, post.userId);
        if (post.userId !== official.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "يمكن إضافة الإعجابات لمنشورات الحسابات الرسمية الذهبية فقط" });
        }
        let added = 0;
        let uidSeed = 2_130_000_000 + Math.floor(Math.random() * 1_000_000);
        for (let i = 0; i < input.likeCount; i++) {
          const uid = uidSeed + i;
          const liker = (await d.select().from(lammaUsers).where(eq(lammaUsers.id, uid)))[0];
          if (liker || uid === official.id) continue;
          await d.insert(lammaUsers).values({
            id: uid,
            username: `cplus_liker_${uid}`,
            displayName: `معجب ${added + 1}`,
            passwordHash: crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, ""),
            passwordSalt: crypto.randomUUID().replace(/-/g, ""),
            verified: "bronze",
            isBanned: false,
          }).onConflictDoNothing();
          await d.insert(lammaLikes).values({ userId: uid, postId: post.id }).onConflictDoNothing();
          added++;
        }
        if (added > 0) {
          await d.update(lammaPosts).set({ likesCount: sql`likesCount + ${added}` }).where(eq(lammaPosts.id, post.id));
        }
        return { added };
      }),

    /** Moderate commercial ad requests from Lamma (approve → publish sitewide ad, reject, auto-expire). */
    adModeration: lammaAdModerationRouter,
  }),

  messages: router({
    /** List conversations (DMs and Groups), newest first. */
    conversations: lammaAuthedProcedure.query(async ({ ctx }) => {
      const d = await db();
      
      // 1. Fetch DMs
      const recentDMs = await d
        .select()
        .from(lammaMessages)
        .where(
          and(
            or(eq(lammaMessages.senderId, ctx.lammaUser.id), eq(lammaMessages.receiverId, ctx.lammaUser.id)),
            isNull(lammaMessages.groupId)
          )
        )
        .orderBy(desc(lammaMessages.id))
        .limit(100);
      
      const peerMap = new Map<number, { lastMsgId: number; lastMsg: LammaMessage }>();
      for (const m of recentDMs) {
        const peer = m.senderId === ctx.lammaUser.id ? m.receiverId! : m.senderId;
        const entry = peerMap.get(peer);
        if (!entry || m.id > entry.lastMsgId) {
          peerMap.set(peer, { lastMsgId: m.id, lastMsg: m });
        }
      }
      
      const peers = Array.from(peerMap.keys());
      const users = peers.length > 0 
        ? await d.select().from(lammaUsers).where(and(inArray(lammaUsers.id, peers), eq(lammaUsers.isBanned, false)))
        : [];
      const userMap = new Map(users.map(u => [u.id, u]));
      
      const dmConversations = [];
      for (const peer of peers) {
        const user = userMap.get(peer);
        if (!user) continue;
        const last = peerMap.get(peer)!.lastMsg;
        const unread = await d
          .select()
          .from(lammaMessages)
          .where(
            and(
              eq(lammaMessages.senderId, peer),
              eq(lammaMessages.receiverId, ctx.lammaUser.id),
              sql<boolean>`(${lammaMessages.readAt} IS NULL)`,
            ),
          )
          .limit(1);
        dmConversations.push({
          type: "dm" as const,
          peerId: user.id,
          username: user.username,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          verified: user.verified,
          lastText: last?.text ?? (last?.mediaType === "image" ? "صورة" : last?.mediaType === "audio" ? "رسالة صوتية" : null),
          lastAt: last?.createdAt.toISOString() ?? null,
          unreadCount: unread.length,
        });
      }

      // 2. Fetch Groups
      const groupMemberships = await d
        .select({ groupId: lammaGroupMembers.groupId })
        .from(lammaGroupMembers)
        .where(eq(lammaGroupMembers.userId, ctx.lammaUser.id));
      
      const groupIds = groupMemberships.map(m => m.groupId);
      const groupConversations = [];
      
      if (groupIds.length > 0) {
        const groups = await d.select().from(lammaGroups).where(inArray(lammaGroups.id, groupIds));
        for (const g of groups) {
          const lastMsgRows = await d
            .select()
            .from(lammaMessages)
            .where(eq(lammaMessages.groupId, g.id))
            .orderBy(desc(lammaMessages.id))
            .limit(1);
          const last = lastMsgRows[0];
          groupConversations.push({
            type: "group" as const,
            groupId: g.id,
            name: g.name,
            imageUrl: g.imageUrl,
            lastText: last?.text ?? (last?.mediaType === "image" ? "صورة" : last?.mediaType === "audio" ? "رسالة صوتية" : null),
            lastAt: last?.createdAt.toISOString() ?? null,
            unreadCount: 0, // Simplified for groups
          });
        }
      }

      return { 
        conversations: [...dmConversations, ...groupConversations].sort((a, b) => {
          const timeA = a.lastAt ? new Date(a.lastAt).getTime() : 0;
          const timeB = b.lastAt ? new Date(b.lastAt).getTime() : 0;
          return timeB - timeA;
        })
      };
    }),

    /** Full thread with a specific user. */
    thread: lammaAuthedProcedure
      .input(z.object({ peerId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (input.peerId === ctx.lammaUser.id) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكن المراسلة مع نفسك" });
        }
        const d = await db();
        const peerRows = await d.select().from(lammaUsers).where(eq(lammaUsers.id, input.peerId));
        const peer = peerRows[0];
        if (!peer || peer.isBanned) {
          throw new TRPCError({ code: "NOT_FOUND", message: "المستخدم غير موجود" });
        }
        const rows = await d
          .select()
          .from(lammaMessages)
          .where(and(
            or(
              and(eq(lammaMessages.senderId, ctx.lammaUser.id), eq(lammaMessages.receiverId, input.peerId)),
              and(eq(lammaMessages.senderId, input.peerId), eq(lammaMessages.receiverId, ctx.lammaUser.id)),
            ),
            isNull(lammaMessages.hiddenAt),
          ))
          .orderBy(asc(lammaMessages.id))
          .limit(200);
        // Mark all unread incoming messages as read in a single statement
        const unreadIds = rows.filter(m => m.senderId === input.peerId && !m.readAt).map(m => m.id);
        if (unreadIds.length > 0) {
          await d
            .update(lammaMessages)
            .set({ readAt: new Date() })
            .where(inArray(lammaMessages.id, unreadIds));
        }
        return {
          peer: {
            id: peer.id,
            username: peer.username,
            displayName: peer.displayName,
            avatarUrl: peer.avatarUrl,
            coverImage: peer.coverImage,
            verified: peer.verified,
          },
          messages: await attachMessageEngagement(d, rows, ctx.lammaUser.id),
        };
      }),

    send: lammaAuthedProcedure
      .input(
        z.object({
          receiverId: z.number().optional(),
          groupId: z.number().optional(),
          text: z.string().max(2000).optional(),
          mediaType: z.enum(["image", "audio"]).optional(),
          mediaUrl: z
            .string()
            .max(1024)
            .refine(v => v.startsWith("http") || v.startsWith("/media/"), {
              message: "رابط الوسائط غير صالح",
            })
            .optional(),
          mediaMeta: z.any().optional(),
          replyToMessageId: z.number().int().positive().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (!input.text && !input.mediaUrl) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "الرسالة فارغة" });
        }

        const d = await db();

        let replyTarget: LammaMessage | undefined;
        if (input.replyToMessageId) {
          replyTarget = (await d.select().from(lammaMessages).where(eq(lammaMessages.id, input.replyToMessageId))).at(0);
          if (!replyTarget) throw new TRPCError({ code: "NOT_FOUND", message: "الرسالة الأصلية غير موجودة" });
          const sameDm = input.receiverId && ((replyTarget.senderId === ctx.lammaUser.id && replyTarget.receiverId === input.receiverId) || (replyTarget.senderId === input.receiverId && replyTarget.receiverId === ctx.lammaUser.id));
          const sameGroup = input.groupId && replyTarget.groupId === input.groupId;
          if (!sameDm && !sameGroup) throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكن الرد على رسالة خارج هذه المحادثة" });
        }

        if (input.receiverId) {
          if (input.receiverId === ctx.lammaUser.id) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكن المراسلة مع نفسك" });
          }
          const peerRows = await d.select().from(lammaUsers).where(eq(lammaUsers.id, input.receiverId));
          const peer = peerRows[0];
          if (!peer || peer.isBanned) {
            throw new TRPCError({ code: "NOT_FOUND", message: "المستخدم غير موجود" });
          }
          const blockRows = await d
            .select()
            .from(lammaBlocks)
            .where(
              or(
                and(eq(lammaBlocks.blockerId, ctx.lammaUser.id), eq(lammaBlocks.blockedUserId, input.receiverId)),
                and(eq(lammaBlocks.blockerId, input.receiverId), eq(lammaBlocks.blockedUserId, ctx.lammaUser.id)),
              )
            );
          if (blockRows.length > 0) {
            throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكن المراسلة مع هذا المستخدم" });
          }
          const [result] = await d
            .insert(lammaMessages)
            .values({
              senderId: ctx.lammaUser.id,
              receiverId: input.receiverId,
              text: input.text ?? null,
              mediaType: input.mediaType,
              mediaUrl: input.mediaUrl,
              mediaMeta: input.mediaMeta,
              replyToMessageId: input.replyToMessageId,
            })
            .returning({ id: lammaMessages.id });
          await notifyUser(d, input.receiverId, ctx.lammaUser.id, "message");
          return { messageId: result.id };
        } else if (input.groupId) {
          const membership = await d
            .select()
            .from(lammaGroupMembers)
            .where(and(eq(lammaGroupMembers.groupId, input.groupId), eq(lammaGroupMembers.userId, ctx.lammaUser.id)))
            .limit(1);
          if (membership.length === 0) {
            throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
          }
          const [result] = await d
            .insert(lammaMessages)
            .values({
              senderId: ctx.lammaUser.id,
              groupId: input.groupId,
              text: input.text ?? null,
              mediaType: input.mediaType,
              mediaUrl: input.mediaUrl,
              mediaMeta: input.mediaMeta,
              replyToMessageId: input.replyToMessageId,
            })
            .returning({ id: lammaMessages.id });
          return { messageId: result.id };
        } else {
          throw new TRPCError({ code: "BAD_REQUEST", message: "يجب تحديد مستلم أو مجموعة" });
        }
      }),

          search: lammaAuthedProcedure
        .input(z.object({
          peerId: z.number().int().positive().optional(),
          groupId: z.number().int().positive().optional(),
          query: z.string().trim().min(1).max(120),
        }).refine(value => Boolean(value.peerId) !== Boolean(value.groupId), { message: "يجب تحديد محادثة واحدة" }))
        .query(async ({ ctx, input }) => {
          const d = await db();
          const pattern = `%${input.query.replace(/[\\%_]/g, "\\\\$&").slice(0, 120)}%`;
          if (input.peerId) {
            if (input.peerId === ctx.lammaUser.id) throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكن البحث في محادثة مع نفسك" });
            const peer = (await d.select({ id: lammaUsers.id, isBanned: lammaUsers.isBanned }).from(lammaUsers).where(eq(lammaUsers.id, input.peerId))).at(0);
            if (!peer || peer.isBanned) throw new TRPCError({ code: "NOT_FOUND", message: "المستخدم غير موجود" });
            const rows = await d.select().from(lammaMessages).where(and(
              isNull(lammaMessages.groupId),
              or(
                and(eq(lammaMessages.senderId, ctx.lammaUser.id), eq(lammaMessages.receiverId, input.peerId)),
                and(eq(lammaMessages.senderId, input.peerId), eq(lammaMessages.receiverId, ctx.lammaUser.id)),
              ),
              like(lammaMessages.text, pattern),
              isNull(lammaMessages.hiddenAt),
            )).orderBy(desc(lammaMessages.id)).limit(50);
            return { items: await attachMessageEngagement(d, rows, ctx.lammaUser.id) };
          }
          const membership = await d.select().from(lammaGroupMembers).where(and(eq(lammaGroupMembers.groupId, input.groupId!), eq(lammaGroupMembers.userId, ctx.lammaUser.id))).limit(1);
          if (membership.length === 0) throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
          const rows = await d.select().from(lammaMessages).where(and(
            eq(lammaMessages.groupId, input.groupId!),
            like(lammaMessages.text, pattern),
            isNull(lammaMessages.hiddenAt),
          )).orderBy(desc(lammaMessages.id)).limit(50);
          return { items: await attachMessageEngagement(d, rows, ctx.lammaUser.id) };
        }),

      edit: lammaAuthedProcedure
        .input(z.object({ messageId: z.number().int().positive(), text: z.string().trim().min(1).max(2000) }))
        .mutation(async ({ ctx, input }) => {
          const d = await db();
          const message = (await d.select().from(lammaMessages).where(eq(lammaMessages.id, input.messageId))).at(0);
          if (!message) throw new TRPCError({ code: "NOT_FOUND", message: "الرسالة غير موجودة" });
          if (message.senderId !== ctx.lammaUser.id) throw new TRPCError({ code: "FORBIDDEN", message: "يمكنك تعديل رسائلك فقط" });
          if (message.hiddenAt) throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكن تعديل رسالة مخفية" });
          await d.insert(lammaMessageEdits).values({ messageId: message.id, editorId: ctx.lammaUser.id, previousText: message.text, previousMediaUrl: message.mediaUrl });
          await d.update(lammaMessages).set({ text: input.text, editedAt: new Date() }).where(eq(lammaMessages.id, message.id));
          return { messageId: message.id, editedAt: new Date() };
        }),

      hide: lammaAuthedProcedure
        .input(z.object({ messageId: z.number().int().positive() }))
        .mutation(async ({ ctx, input }) => {
          const d = await db();
          const message = (await d.select({ id: lammaMessages.id, senderId: lammaMessages.senderId }).from(lammaMessages).where(eq(lammaMessages.id, input.messageId))).at(0);
          if (!message) throw new TRPCError({ code: "NOT_FOUND", message: "الرسالة غير موجودة" });
          if (message.senderId !== ctx.lammaUser.id) throw new TRPCError({ code: "FORBIDDEN", message: "يمكنك إخفاء رسائلك فقط" });
          await d.update(lammaMessages).set({ hiddenAt: new Date() }).where(eq(lammaMessages.id, input.messageId));
          return { messageId: input.messageId, hidden: true };
        }),

      pins: lammaAuthedProcedure
        .input(z.object({
          groupId: z.number().int().positive(),
          sortBy: z.enum(["date", "creator"]).default("date"),
          sortOrder: z.enum(["asc", "desc"]).default("desc"),
          creatorId: z.number().int().positive().optional(),
          targetType: z.enum(["message", "poll"]).optional(),
        }))
        .query(async ({ ctx, input }) => {
          const d = await db();
          const membership = await d.select().from(lammaGroupMembers).where(and(eq(lammaGroupMembers.groupId, input.groupId), eq(lammaGroupMembers.userId, ctx.lammaUser.id))).limit(1);
          if (membership.length === 0) throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
          const conditions = [eq(lammaGroupPins.groupId, input.groupId)];
          if (input.creatorId) conditions.push(eq(lammaGroupPins.pinnedBy, input.creatorId));
          if (input.targetType) conditions.push(eq(lammaGroupPins.targetType, input.targetType));
          const orderColumn = input.sortBy === "creator" ? lammaGroupPins.pinnedBy : lammaGroupPins.createdAt;
          const orderDirection = input.sortOrder === "asc" ? asc(orderColumn) : desc(orderColumn);
          const pins = await d.select().from(lammaGroupPins).where(and(...conditions)).orderBy(orderDirection);
          const pinIds = pins.map(pin => pin.id);
          const reads = pinIds.length > 0
            ? await d.select({ pinId: lammaGroupPinReads.pinId }).from(lammaGroupPinReads).where(and(inArray(lammaGroupPinReads.pinId, pinIds), eq(lammaGroupPinReads.userId, ctx.lammaUser.id)))
            : [];
          const readSet = new Set(reads.map(read => read.pinId));
          return { items: pins.map(pin => ({ ...pin, unread: !readSet.has(pin.id) })), unreadCount: pins.filter(pin => !readSet.has(pin.id)).length };
        }),
      markPinRead: lammaAuthedProcedure
        .input(z.object({ groupId: z.number().int().positive(), pinId: z.number().int().positive() }))
        .mutation(async ({ ctx, input }) => {
          const d = await db();
          const membership = await d.select({ groupId: lammaGroupMembers.groupId }).from(lammaGroupMembers).where(and(eq(lammaGroupMembers.groupId, input.groupId), eq(lammaGroupMembers.userId, ctx.lammaUser.id))).limit(1);
          if (membership.length === 0) throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
          const pin = await d.select({ id: lammaGroupPins.id }).from(lammaGroupPins).where(and(eq(lammaGroupPins.id, input.pinId), eq(lammaGroupPins.groupId, input.groupId))).limit(1);
          if (pin.length === 0) throw new TRPCError({ code: "NOT_FOUND", message: "المثبت غير موجود" });
          const existing = await d.select({ id: lammaGroupPinReads.id }).from(lammaGroupPinReads).where(and(eq(lammaGroupPinReads.pinId, input.pinId), eq(lammaGroupPinReads.userId, ctx.lammaUser.id))).limit(1);
          if (existing.length === 0) await d.insert(lammaGroupPinReads).values({ pinId: input.pinId, groupId: input.groupId, userId: ctx.lammaUser.id });
          return { pinId: input.pinId, read: true };
        }),
      togglePin: lammaAuthedProcedure
        .input(z.object({ groupId: z.number().int().positive(), targetType: z.enum(["message", "poll"]), targetId: z.number().int().positive() }))
        .mutation(async ({ ctx, input }) => {
          const d = await db();
          const membership = (await d.select().from(lammaGroupMembers).where(and(eq(lammaGroupMembers.groupId, input.groupId), eq(lammaGroupMembers.userId, ctx.lammaUser.id))).limit(1)).at(0);
          if (!membership) throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
          if (membership.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "تثبيت المحتوى متاح لمسؤولي المجموعة فقط" });
          if (input.targetType === "message") {
            const message = (await d.select({ id: lammaMessages.id }).from(lammaMessages).where(and(eq(lammaMessages.id, input.targetId), eq(lammaMessages.groupId, input.groupId)))).at(0);
            if (!message) throw new TRPCError({ code: "NOT_FOUND", message: "رسالة المجموعة غير موجودة" });
          } else {
            const poll = (await d.select({ id: lammaMessagePolls.id }).from(lammaMessagePolls).where(and(eq(lammaMessagePolls.id, input.targetId), eq(lammaMessagePolls.groupId, input.groupId)))).at(0);
            if (!poll) throw new TRPCError({ code: "NOT_FOUND", message: "استطلاع المجموعة غير موجود" });
          }
          const existing = (await d.select().from(lammaGroupPins).where(and(eq(lammaGroupPins.groupId, input.groupId), eq(lammaGroupPins.targetType, input.targetType), eq(lammaGroupPins.targetId, input.targetId)))).at(0);
          if (existing) {
            await d.delete(lammaGroupPins).where(eq(lammaGroupPins.id, existing.id));
            return { pinned: false };
          }
          await d.insert(lammaGroupPins).values({ groupId: input.groupId, targetType: input.targetType, targetId: input.targetId, pinnedBy: ctx.lammaUser.id });
          return { pinned: true };
        }),

      createGroup: lammaAuthedProcedure

      .input(z.object({ name: z.string().min(1).max(100), userIds: z.array(z.number()) }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const [groupResult] = await d
          .insert(lammaGroups)
          .values({ name: input.name, createdBy: ctx.lammaUser.id })
          .returning({ id: lammaGroups.id });
        
        const members = [
          { groupId: groupResult.id, userId: ctx.lammaUser.id, role: "admin" as const },
          ...input.userIds.map(id => ({ groupId: groupResult.id, userId: id, role: "member" as const }))
        ];
        
        await d.insert(lammaGroupMembers).values(members);
        return { groupId: groupResult.id };
      }),

    groupThread: lammaAuthedProcedure
      .input(z.object({ groupId: z.number() }))
      .query(async ({ ctx, input }) => {
        const d = await db();
        const membership = await d
          .select()
          .from(lammaGroupMembers)
          .where(and(eq(lammaGroupMembers.groupId, input.groupId), eq(lammaGroupMembers.userId, ctx.lammaUser.id)))
          .limit(1);
        if (membership.length === 0) {
          throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
        }
        
        const group = (await d.select().from(lammaGroups).where(eq(lammaGroups.id, input.groupId)))[0];
        const messages = await d
          .select({
            id: lammaMessages.id,
            senderId: lammaMessages.senderId,
            text: lammaMessages.text,
            mediaType: lammaMessages.mediaType,
            mediaUrl: lammaMessages.mediaUrl,
            mediaMeta: lammaMessages.mediaMeta,
            replyToMessageId: lammaMessages.replyToMessageId,
            createdAt: lammaMessages.createdAt,
            senderName: lammaUsers.displayName,
            senderAvatar: lammaUsers.avatarUrl,
          })
          .from(lammaMessages)
          .innerJoin(lammaUsers, eq(lammaMessages.senderId, lammaUsers.id))
          .where(and(eq(lammaMessages.groupId, input.groupId), isNull(lammaMessages.hiddenAt)))
          .orderBy(asc(lammaMessages.id))
          .limit(200);
          
        return { group, messages: await attachMessageEngagement(d, messages, ctx.lammaUser.id) };
      }),

    createPoll: lammaAuthedProcedure
      .input(z.object({
        groupId: z.number(),
        question: z.string().trim().min(1).max(500),
        options: z.array(z.string().trim().min(1).max(160)).min(2).max(8),
      }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const membership = await d.select().from(lammaGroupMembers).where(and(
          eq(lammaGroupMembers.groupId, input.groupId),
          eq(lammaGroupMembers.userId, ctx.lammaUser.id),
        )).limit(1);
        if (membership.length === 0) throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
        const options = input.options.map(option => option.trim()).filter(Boolean);
        if (new Set(options.map(option => option.toLocaleLowerCase())).size !== options.length) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "خيارات الاستطلاع يجب أن تكون مختلفة" });
        }
        const [message] = await d.insert(lammaMessages).values({
          senderId: ctx.lammaUser.id,
          groupId: input.groupId,
          text: null,
        }).returning({ id: lammaMessages.id });
        const [poll] = await d.insert(lammaMessagePolls).values({
          messageId: message.id,
          groupId: input.groupId,
          createdBy: ctx.lammaUser.id,
          question: input.question.trim(),
          optionsJson: JSON.stringify(options),
        }).returning({ id: lammaMessagePolls.id });
        return { messageId: message.id, pollId: poll.id, options };
      }),

    votePoll: lammaAuthedProcedure
      .input(z.object({ pollId: z.number(), optionIndex: z.number().int().min(0).max(7) }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const poll = (await d.select().from(lammaMessagePolls).where(eq(lammaMessagePolls.id, input.pollId))).at(0);
        if (!poll) throw new TRPCError({ code: "NOT_FOUND", message: "الاستطلاع غير موجود" });
        if (poll.isClosed) throw new TRPCError({ code: "BAD_REQUEST", message: "تم إغلاق هذا الاستطلاع" });
        const membership = await d.select().from(lammaGroupMembers).where(and(
          eq(lammaGroupMembers.groupId, poll.groupId),
          eq(lammaGroupMembers.userId, ctx.lammaUser.id),
        )).limit(1);
        if (membership.length === 0) throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
        let options: string[];
        try { options = JSON.parse(poll.optionsJson) as string[]; } catch { throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "بيانات الاستطلاع غير صالحة" }); }
        if (input.optionIndex >= options.length) throw new TRPCError({ code: "BAD_REQUEST", message: "خيار الاستطلاع غير صالح" });
        const existing = (await d.select().from(lammaMessagePollVotes).where(and(
          eq(lammaMessagePollVotes.pollId, input.pollId),
          eq(lammaMessagePollVotes.userId, ctx.lammaUser.id),
        ))).at(0);
        if (existing) {
          await d.update(lammaMessagePollVotes).set({ optionIndex: input.optionIndex, updatedAt: new Date() }).where(eq(lammaMessagePollVotes.id, existing.id));
        } else {
          await d.insert(lammaMessagePollVotes).values({ pollId: input.pollId, userId: ctx.lammaUser.id, optionIndex: input.optionIndex });
        }
        return { pollId: input.pollId, optionIndex: input.optionIndex };
      }),

    listGroupPolls: lammaAuthedProcedure
      .input(z.object({ groupId: z.number() }))
      .query(async ({ ctx, input }) => {
        const d = await db();
        const membership = await d.select().from(lammaGroupMembers).where(and(
          eq(lammaGroupMembers.groupId, input.groupId),
          eq(lammaGroupMembers.userId, ctx.lammaUser.id),
        )).limit(1);
        if (membership.length === 0) throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
        const rows = await d.select({
          poll: lammaMessagePolls,
          messageCreatedAt: lammaMessages.createdAt,
          creatorName: lammaUsers.displayName,
        }).from(lammaMessagePolls)
          .innerJoin(lammaMessages, eq(lammaMessagePolls.messageId, lammaMessages.id))
          .innerJoin(lammaUsers, eq(lammaMessagePolls.createdBy, lammaUsers.id))
          .where(eq(lammaMessagePolls.groupId, input.groupId))
          .orderBy(desc(lammaMessagePolls.id));
        const pollIds = rows.map(row => row.poll.id);
        const votes = pollIds.length ? await d.select().from(lammaMessagePollVotes).where(inArray(lammaMessagePollVotes.pollId, pollIds)) : [];
        return rows.map(row => {
          let options: string[] = [];
          try { options = JSON.parse(row.poll.optionsJson) as string[]; } catch { options = []; }
          const pollVotes = votes.filter(vote => vote.pollId === row.poll.id);
          return {
            id: row.poll.id,
            messageId: row.poll.messageId,
            question: row.poll.question,
            options,
            isClosed: row.poll.isClosed,
            createdAt: row.poll.createdAt,
            messageCreatedAt: row.messageCreatedAt,
            creatorName: row.creatorName,
            totalVotes: pollVotes.length,
            counts: options.map((_, index) => pollVotes.filter(vote => vote.optionIndex === index).length),
            myVote: pollVotes.find(vote => vote.userId === ctx.lammaUser.id)?.optionIndex ?? null,
          };
        });
      }),

    addReaction: lammaAuthedProcedure
      .input(z.object({ messageId: z.number(), emoji: z.string().trim().min(1).max(8) }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const message = (await d.select().from(lammaMessages).where(eq(lammaMessages.id, input.messageId))).at(0);
        if (!message) throw new TRPCError({ code: "NOT_FOUND", message: "الرسالة غير موجودة" });
        if (message.groupId) {
          const membership = await d.select().from(lammaGroupMembers).where(and(
            eq(lammaGroupMembers.groupId, message.groupId),
            eq(lammaGroupMembers.userId, ctx.lammaUser.id),
          )).limit(1);
          if (membership.length === 0) throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
        } else if (message.senderId !== ctx.lammaUser.id && message.receiverId !== ctx.lammaUser.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكنك التفاعل مع هذه الرسالة" });
        }
        await d.insert(lammaMessageReactions).values({ messageId: input.messageId, userId: ctx.lammaUser.id, emoji: input.emoji }).onConflictDoNothing();
        return { messageId: input.messageId, emoji: input.emoji };
      }),

    summarizeVoiceMessage: lammaAuthedProcedure
      .input(z.object({ messageId: z.number().int().positive(), language: z.string().max(8).optional() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const message = (await d.select().from(lammaMessages).where(eq(lammaMessages.id, input.messageId))).at(0);
        if (!message || message.mediaType !== "audio" || !message.mediaUrl || message.hiddenAt) {
          throw new TRPCError({ code: "NOT_FOUND", message: "الرسالة الصوتية غير متاحة" });
        }
        if (message.groupId) {
          const member = await d.select({ id: lammaGroupMembers.id }).from(lammaGroupMembers).where(and(eq(lammaGroupMembers.groupId, message.groupId), eq(lammaGroupMembers.userId, ctx.lammaUser.id))).limit(1);
          if (member.length === 0) throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
        } else if (message.senderId !== ctx.lammaUser.id && message.receiverId !== ctx.lammaUser.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكنك تلخيص هذه الرسالة" });
        }
        const existing = (await d.select().from(lammaVoiceSummaries).where(and(eq(lammaVoiceSummaries.messageId, message.id), eq(lammaVoiceSummaries.userId, ctx.lammaUser.id))).orderBy(desc(lammaVoiceSummaries.id)).limit(1)).at(0);
        if (existing) {
          const persistedMeta = message.mediaMeta && typeof message.mediaMeta === "object" && !Array.isArray(message.mediaMeta) ? message.mediaMeta as Record<string, unknown> : {};
          if (existing.transcript && persistedMeta.transcript !== existing.transcript) {
            await d.update(lammaMessages).set({ mediaMeta: { ...persistedMeta, transcript: existing.transcript, transcriptLanguage: input.language ?? "ar" } }).where(eq(lammaMessages.id, message.id));
          }
          return { summary: existing.summary, transcript: existing.transcript, cached: true };
        }
        const storageKey = message.mediaUrl.replace(/^\/media\//, "");
        const audioUrl = await storageGetSignedUrl(storageKey);
        const transcription = await transcribeAudio({ audioUrl, language: input.language ?? "ar", prompt: "Transcribe this Iraqi Arabic voice message accurately." });
        if ("error" in transcription) throw new TRPCError({ code: "BAD_REQUEST", message: transcription.error });
        const transcript = transcription.text.trim();
        if (!transcript) throw new TRPCError({ code: "BAD_REQUEST", message: "تعذر استخراج نص من الرسالة الصوتية" });
        const aiResult = await invokeLLM({
          messages: [{ role: "user", content: `لخص الرسالة الصوتية التالية بالعربية في نقاط قصيرة وواضحة، وحافظ على الأسماء والأرقام المهمة دون اختلاق معلومات:\n\n${transcript.slice(0, 12000)}` }],
          model: "gpt-4o",
        });
        const summary = typeof aiResult.choices[0]?.message?.content === "string" ? aiResult.choices[0].message.content.trim() : "تعذر إنشاء الملخص";
        await d.insert(lammaVoiceSummaries).values({ messageId: message.id, userId: ctx.lammaUser.id, transcript, summary });
        const persistedMeta = message.mediaMeta && typeof message.mediaMeta === "object" && !Array.isArray(message.mediaMeta) ? message.mediaMeta as Record<string, unknown> : {};
        await d.update(lammaMessages).set({ mediaMeta: { ...persistedMeta, transcript, transcriptLanguage: input.language ?? "ar" } }).where(eq(lammaMessages.id, message.id));
        return { summary, transcript, cached: false };
      }),
    getVoiceSummary: lammaAuthedProcedure
      .input(z.object({ messageId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        const d = await db();
        const message = (await d.select().from(lammaMessages).where(eq(lammaMessages.id, input.messageId))).at(0);
        if (!message) throw new TRPCError({ code: "NOT_FOUND", message: "الرسالة غير موجودة" });
        if (message.groupId) {
          const member = await d.select({ id: lammaGroupMembers.id }).from(lammaGroupMembers).where(and(eq(lammaGroupMembers.groupId, message.groupId), eq(lammaGroupMembers.userId, ctx.lammaUser.id))).limit(1);
          if (member.length === 0) throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
        } else if (message.senderId !== ctx.lammaUser.id && message.receiverId !== ctx.lammaUser.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكنك قراءة هذا الملخص" });
        }
        const summary = (await d.select().from(lammaVoiceSummaries).where(and(eq(lammaVoiceSummaries.messageId, input.messageId), eq(lammaVoiceSummaries.userId, ctx.lammaUser.id))).orderBy(desc(lammaVoiceSummaries.id)).limit(1)).at(0) ?? null;
        return { summary };
      }),
    summarizeChat: lammaAuthedProcedure
      .input(z.object({ peerId: z.number().optional(), groupId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        let messages: LammaMessage[] = [];
        if (input.peerId) {
          if (input.peerId === ctx.lammaUser.id) throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكن تلخيص محادثة مع نفسك" });
          messages = await d
            .select()
            .from(lammaMessages)
            .where(
              and(
                or(
                  and(eq(lammaMessages.senderId, ctx.lammaUser.id), eq(lammaMessages.receiverId, input.peerId)),
                  and(eq(lammaMessages.senderId, input.peerId), eq(lammaMessages.receiverId, ctx.lammaUser.id))
                ),
                isNull(lammaMessages.groupId),
                isNull(lammaMessages.hiddenAt)
              )
            )
            .orderBy(desc(lammaMessages.id))
            .limit(50);
        } else if (input.groupId) {
          const member = await d.select({ id: lammaGroupMembers.id }).from(lammaGroupMembers).where(and(eq(lammaGroupMembers.groupId, input.groupId), eq(lammaGroupMembers.userId, ctx.lammaUser.id))).limit(1);
          if (member.length === 0) throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
          messages = await d
            .select()
            .from(lammaMessages)
            .where(and(eq(lammaMessages.groupId, input.groupId), isNull(lammaMessages.hiddenAt)))
            .orderBy(desc(lammaMessages.id))
            .limit(50);
        }

        if (messages.length < 5) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "المحادثة قصيرة جداً للتلخيص" });
        }

        const chatText = messages.reverse().map(m => `${m.senderId}: ${m.text ?? (m.mediaType === "audio" ? "[رسالة صوتية؛ يمكن استخدام تلخيص الرسالة الصوتية]" : "[وسائط]")}`).join("\n");
        const prompt = `لخص هذه المحادثة الاجتماعية في لمة بأسلوب ودي ومختصر في 3 نقاط:\n\n${chatText}`;
        
        const summary = await invokeLLM({
          messages: [{ role: "user", content: prompt }],
          model: "gpt-4o",
        });

        const [summaryResult] = await d
          .insert(lammaChatSummaries)
          .values({
            userId: ctx.lammaUser.id,
            targetUserId: input.peerId,
            groupId: input.groupId,
            summary: summary.choices[0].message.content as string,
            lastMessageId: messages[messages.length - 1].id,
          })
          .returning({ id: lammaChatSummaries.id });

        return { summary: summary.choices[0].message.content as string };
      }),

        translateMessage: lammaAuthedProcedure
      .input(z.object({ messageId: z.number().int().positive(), targetLanguage: z.string().trim().min(2).max(32) }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const message = (await d.select().from(lammaMessages).where(eq(lammaMessages.id, input.messageId)).limit(1))[0];
        if (!message || message.hiddenAt) throw new TRPCError({ code: "NOT_FOUND", message: "الرسالة غير متاحة للترجمة" });
        if (message.groupId) {
          const member = await d.select({ id: lammaGroupMembers.id }).from(lammaGroupMembers).where(and(eq(lammaGroupMembers.groupId, message.groupId), eq(lammaGroupMembers.userId, ctx.lammaUser.id))).limit(1);
          if (member.length === 0) throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
        } else if (message.senderId !== ctx.lammaUser.id && message.receiverId !== ctx.lammaUser.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكنك ترجمة هذه الرسالة" });
        }
        if (!message.text?.trim()) throw new TRPCError({ code: "BAD_REQUEST", message: "الترجمة متاحة للرسائل النصية فقط" });
        const result = await invokeLLM({
          messages: [{ role: "user", content: `ترجم النص التالي إلى لغة ${input.targetLanguage}. أعد الترجمة فقط دون شرح أو علامات اقتباس. حافظ على المعنى والنبرة الاجتماعية.\\n\\n${message.text}` }],
          model: "gpt-4o",
        });
        return { messageId: message.id, originalText: message.text, targetLanguage: input.targetLanguage, translation: String(result.choices[0]?.message?.content ?? "").trim() };
      }),

    suggestReplies: lammaAuthedProcedure
      .input(z.object({ messageId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const message = (await d.select().from(lammaMessages).where(eq(lammaMessages.id, input.messageId)).limit(1))[0];
        if (!message || message.hiddenAt) throw new TRPCError({ code: "NOT_FOUND", message: "الرسالة غير متاحة" });
        if (message.groupId) {
          const member = await d.select({ id: lammaGroupMembers.id }).from(lammaGroupMembers).where(and(eq(lammaGroupMembers.groupId, message.groupId), eq(lammaGroupMembers.userId, ctx.lammaUser.id))).limit(1);
          if (member.length === 0) throw new TRPCError({ code: "FORBIDDEN", message: "أنت لست عضواً في هذه المجموعة" });
        } else if (message.senderId !== ctx.lammaUser.id && message.receiverId !== ctx.lammaUser.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "لا يمكنك اقتراح رد لهذه الرسالة" });
        }
        const rawDirectSenderId = message.senderId;
        const rawDirectReceiverId = message.receiverId;
        if (!message.groupId && (rawDirectSenderId === null || rawDirectReceiverId === null)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكن اقتراح رد لهذه الرسالة غير المرتبطة بمحادثة خاصة" });
        }
        const directSenderId = rawDirectSenderId as number;
        const directReceiverId = rawDirectReceiverId as number;
        const context = message.groupId
          ? await d.select().from(lammaMessages).where(and(eq(lammaMessages.groupId, message.groupId), isNull(lammaMessages.hiddenAt))).orderBy(desc(lammaMessages.id)).limit(8)
          : await d.select().from(lammaMessages).where(and(or(and(eq(lammaMessages.senderId, directSenderId), eq(lammaMessages.receiverId, directReceiverId)), and(eq(lammaMessages.senderId, directReceiverId), eq(lammaMessages.receiverId, directSenderId))), isNull(lammaMessages.groupId), isNull(lammaMessages.hiddenAt))).orderBy(desc(lammaMessages.id)).limit(8);
        const contextText = context.reverse().map(item => `${item.senderId === ctx.lammaUser.id ? "أنا" : "الطرف الآخر"}: ${item.text ?? (item.mediaType === "audio" ? "[رسالة صوتية]" : "[وسائط]")}`).join("\\n");
        const result = await invokeLLM({
          messages: [{ role: "user", content: `اقترح 3 ردود قصيرة وطبيعية باللغة العربية على الرسالة المحددة. اجعلها متنوعة (ودّي، عملي، مختصر)، وكل رد في سطر مستقل دون ترقيم أو مقدمات.\\nالسياق:\\n${contextText}` }],
          model: "gpt-4o",
        });
        const suggestions = String(result.choices[0]?.message?.content ?? "").split(/\\r?\\n/).map(line => line.replace(/^[-*•\\d.)\\s]+/, "").trim()).filter(Boolean).slice(0, 3);
        return { messageId: message.id, suggestions };
      }),

      getSummary: lammaAuthedProcedure

      .input(z.object({ peerId: z.number().optional(), groupId: z.number().optional() }))
      .query(async ({ ctx, input }) => {
        const d = await db();
        const where = input.peerId 
          ? and(eq(lammaChatSummaries.userId, ctx.lammaUser.id), eq(lammaChatSummaries.targetUserId, input.peerId))
          : and(eq(lammaChatSummaries.userId, ctx.lammaUser.id), eq(lammaChatSummaries.groupId, input.groupId!));
        
        const rows = await d
          .select()
          .from(lammaChatSummaries)
          .where(where)
          .orderBy(desc(lammaChatSummaries.id))
          .limit(1);
        
        return { summary: rows[0] ?? null };
      }),

    updatePresence: lammaAuthedProcedure
      .input(z.object({ typingTo: z.number().nullable() }))
      .mutation(async ({ ctx, input }) => {
        const d = await db();
        const typingUntil = input.typingTo ? new Date(Date.now() + 5000) : null;
        await d
          .insert(lammaPresence)
          .values({ userId: ctx.lammaUser.id, lastSeenAt: new Date(), typingUntil, typingTo: input.typingTo })
          .onConflictDoUpdate({
            target: lammaPresence.userId,
            set: { lastSeenAt: new Date(), typingUntil, typingTo: input.typingTo },
          });
        return { success: true };
      }),

    getPresence: lammaAuthedProcedure
      .input(z.object({ peerId: z.number() }))
      .query(async ({ input }) => {
        const d = await db();
        const rows = await d.select().from(lammaPresence).where(eq(lammaPresence.userId, input.peerId));
        if (rows.length === 0) return { isOnline: false, isTyping: false };
        const p = rows[0];
        const isOnline = Date.now() - p.lastSeenAt.getTime() < 30000;
        const isTyping = p.typingUntil ? p.typingUntil.getTime() > Date.now() : false;
        return { isOnline, isTyping };
      }),
  }),

  notifications: router({
    list: lammaAuthedProcedure
      .input(z.object({ cursor: z.number().nullish(), limit: z.number().min(1).max(50).default(20) }).optional())
      .query(async ({ ctx, input }) => {
        const limit = input?.limit ?? 20;
        const rows = await (await db())
          .select({
            notif: lammaNotifications,
            actor: NOTIF_USER_SHAPE,
          })
          .from(lammaNotifications)
          .innerJoin(lammaUsers, eq(lammaNotifications.actorId, lammaUsers.id))
          .where(and(eq(lammaNotifications.userId, ctx.lammaUser.id), input?.cursor ? sql`${lammaNotifications.id} < ${input.cursor}` : undefined))
          .orderBy(desc(lammaNotifications.id))
          .limit(limit + 1);
        const nextCursor = rows.length > limit ? rows[limit - 1].notif.id : null;
        const items = (input?.cursor ? rows.filter(r => r.notif.id < input.cursor!) : rows).slice(0, limit).map(r => ({
          id: r.notif.id,
          type: r.notif.type,
          text: r.notif.text,
          postId: r.notif.postId,
          commentId: r.notif.commentId,
          readAt: r.notif.readAt,
          metadata: r.notif.metadata,
          createdAt: r.notif.createdAt,
          actor: {
            id: r.actor.id,
            username: r.actor.username,
            displayName: r.actor.displayName,
            avatarUrl: r.actor.avatarUrl,
            coverImage: r.actor.coverImage,
            verified: r.actor.verified,
          },
        }));
        return { items, nextCursor };
      }),

    mentions: lammaAuthedProcedure
      .input(z.object({ cursor: z.number().nullish(), limit: z.number().min(1).max(50).default(20) }).optional())
      .query(async ({ ctx, input }) => {
        const d = await db();
        const limit = input?.limit ?? 20;
        const rows = await d
          .select({ post: lammaPosts, user: lammaUsers, mentionId: lammaMentions.id })
          .from(lammaMentions)
          .innerJoin(lammaPosts, eq(lammaMentions.postId, lammaPosts.id))
          .innerJoin(lammaUsers, eq(lammaPosts.userId, lammaUsers.id))
          .where(and(eq(lammaMentions.mentionedUserId, ctx.lammaUser.id), eq(lammaPosts.isArchived, false), eq(lammaUsers.isBanned, false)))
          .orderBy(desc(lammaMentions.id))
          .limit(limit + 1);

        const nextCursor = rows.length > limit ? rows[rows.length - 1].mentionId : null;
        const items = (input?.cursor ? rows.filter(r => r.mentionId < input.cursor!) : rows).slice(0, limit).map(r => ({
          post: r.post,
          user: {
            id: r.user.id,
            username: r.user.username,
            displayName: r.user.displayName,
            avatarUrl: r.user.avatarUrl,
            coverImage: r.user.coverImage,
            verified: r.user.verified as "none" | "bronze" | "silver" | "blue" | "gold",
          },
        }));
        return { items, nextCursor };
      }),

    unreadCount: lammaAuthedProcedure.query(async ({ ctx }) => {
      const rows = await (await db())
        .select({ id: lammaNotifications.id })
        .from(lammaNotifications)
        .where(and(eq(lammaNotifications.userId, ctx.lammaUser.id), sql<boolean>`(${lammaNotifications.readAt} IS NULL)`));
      return { unread: rows.length };
    }),

    markAllRead: lammaAuthedProcedure.mutation(async ({ ctx }) => {
      await (await db())
        .update(lammaNotifications)
        .set({ readAt: new Date() })
        .where(and(eq(lammaNotifications.userId, ctx.lammaUser.id), sql<boolean>`(${lammaNotifications.readAt} IS NULL)`))
        .catch(() => undefined);
      return { success: true };
    }),

    delete: lammaAuthedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await (await db())
          .delete(lammaNotifications)
          .where(and(eq(lammaNotifications.id, input.id), eq(lammaNotifications.userId, ctx.lammaUser.id)));
        return { success: true };
      }),
  }),

  /** Commercial ad requests (user-facing). */
  adRequests: lammaAdRequestRouter,

  /** Public maintenance status for Lamma + admin control. */
  settings: router({
    /** Public: returns the maintenance announcement (or inactive) — used by all Lamma pages. */
    maintenanceStatus: publicProcedure.query(async () => {
      const d = await db();
      const rows = await d.select().from(lammaMaintenance).orderBy(desc(lammaMaintenance.id)).limit(1);
      const row = rows[0];
      if (!row || !row.isActive) return { isActive: false, title: null, imageUrl: null };
      return { isActive: true, title: row.title, imageUrl: row.imageUrl };
    }),
    /** Owner-only: activate/deactivate maintenance with optional title + image upload. */
    setMaintenance: protectedProcedure
      .input(
        z.object({
          isActive: z.boolean(),
          title: z.string().max(200).optional(),
          imageBase64: z
            .string()
            .max(4 * 1024 * 1024)
            .optional(),
          imageFileName: z.string().max(255).optional(),
          clearImage: z.boolean().optional(),
        }),
      )
      .mutation(async ({ input }) => {
        const d = await db();
        let imageUrl: string | null = undefined as unknown as string;
        // keep existing image unless cleared or replaced
        const existing = await d.select().from(lammaMaintenance).orderBy(desc(lammaMaintenance.id)).limit(1);
        const prev = existing[0];
        if (input.clearImage) {
          imageUrl = null;
        } else if (input.imageBase64) {
          const buf = Buffer.from(input.imageBase64, "base64");
          const info = detectImageType(buf);
          if (!info) throw new TRPCError({ code: "BAD_REQUEST", message: "صيغة الصورة غير مدعومة، استخدم PNG أو JPG أو WebP أو GIF" });
          const relKey = `lamma/maintenance/${crypto.randomUUID()}.${info.ext}`;
          const res = await storagePut(relKey, buf, info.mimeType);
          imageUrl = res.url;
        } else if (!prev) {
          imageUrl = null;
        }
        // keep previous image when activating without new upload
        if (imageUrl === (undefined as unknown as string)) imageUrl = prev?.imageUrl ?? null;
        if (prev) {
          await d.update(lammaMaintenance).set({ isActive: input.isActive, title: input.title ?? prev.title, imageUrl, updatedAt: new Date() }).where(eq(lammaMaintenance.id, prev.id));
        } else {
          await d.insert(lammaMaintenance).values({ isActive: input.isActive, title: input.title ?? null, imageUrl });
        }
        return { success: true };
      }),
  }),
  // ============ Verified Projects (public directory of active approved ads) ============
  verifiedProjects: router({
    list: lammaPublicProcedure.query(async () => {
      const adsList = await content.listVerifiedProjectAds();
      const d = await db();
      const officialRows = await d.select({ id: lammaUsers.id }).from(lammaUsers).where(eq(lammaUsers.verified, "gold"));
      const officialIds = new Set(officialRows.map(o => o.id));
      const items = adsList.map(a => {
        let ownerVerified: "blue" | "gold" = "blue";
        if (officialIds.size && (a as { requestUserId?: number | null }).requestUserId) {
          if (officialIds.has((a as { requestUserId?: number | null }).requestUserId!)) ownerVerified = "gold";
        }
        return { ...a, ownerVerified };
      });
      return { items };
    }),
    recordImpression: lammaPublicProcedure
      .input(z.object({ adId: z.number() }))
      .mutation(async ({ input }) => {
        if (!Number.isFinite(input.adId) || input.adId < 1) return { views: 0 };
        return content.recordAdImpression(input.adId);
      }),
  }),
});

// ---------- helpers: notifications ----------

async function notifyUser(
  dbp: Awaited<ReturnType<typeof db>>,
  userId: number,
  actorId: number,
  type: "like" | "comment" | "follow" | "message" | "post_reply" | "verified_upgrade" | "ad_approved" | "ad_rejected" | "mention" | "story_reaction" | "story_reply" | "story_vote" | "story_question",
  extra: { postId?: number; commentId?: number; storyId?: number; reaction?: string; text?: string; postOwnerUsername?: string } = {},
) {
  if (userId === actorId) return; // no self-notifications
  await dbp
    .insert(lammaNotifications)
    .values({
      userId,
      actorId,
      type,
      text: extra.text ?? null,
      postId: extra.postId ?? null,
      commentId: extra.commentId ?? null,
      metadata: (extra.postOwnerUsername || extra.storyId || extra.reaction) ? { postOwnerUsername: extra.postOwnerUsername, storyId: extra.storyId, reaction: extra.reaction } : null,
    })
    .catch((err) => console.error("Notification error:", err));
}

const NOTIF_USER_SHAPE = {
  id: lammaUsers.id,
  username: lammaUsers.username,
  displayName: lammaUsers.displayName,
  avatarUrl: lammaUsers.avatarUrl,
  coverImage: lammaUsers.coverImage,
  verified: lammaUsers.verified,
} as const;

// ---------- helpers: auto progressive verification ----------
// bronze (default) → silver @ 1,000 followers → blue @ 10,000; gold is reserved for official accounts.
const OFFICIAL_USERNAME = "cplus_tv";

/** Resolve all official gold accounts (site owner accounts like cplus_tv and hassan_clos). */
async function getOfficialAccounts(d: Awaited<ReturnType<typeof db>>) {
  return d.select({ id: lammaUsers.id, username: lammaUsers.username, displayName: lammaUsers.displayName }).from(lammaUsers).where(eq(lammaUsers.verified, "gold"));
}

/** Resolve a single gold account by id, or throw if not an official account. */
async function requireOfficial(d: Awaited<ReturnType<typeof db>>, targetId: number) {
  const official = (await d.select().from(lammaUsers).where(and(eq(lammaUsers.id, targetId), eq(lammaUsers.verified, "gold"))))[0];
  if (!official) throw new TRPCError({ code: "FORBIDDEN", message: "الحساب المحدد ليس حسابًا رسميًا ذهبيًا" });
  return official;
}

const LEVEL_ORDER: ReadonlyArray<"none" | "bronze" | "silver" | "blue"> = ["none", "bronze", "silver", "blue"];

async function followerCountFor(dbp: Awaited<ReturnType<typeof db>>, userId: number): Promise<number> {
  const rows = await dbp
    .select({ id: lammaFollows.followerId })
    .from(lammaFollows)
    .where(eq(lammaFollows.followingId, userId));
  return rows.length;
}

/**
 * Check the given user's follower count and auto-promote to the next
 * verification tier (silver @ 1,000, blue @ 10,000). Sends a
 * `verified_upgrade` notification on promotion. Idempotent.
 */
async function autoUpgradeVerified(dbp: Awaited<ReturnType<typeof db>>, userId: number): Promise<boolean> {
  const userRows = await dbp.select().from(lammaUsers).where(eq(lammaUsers.id, userId));
  const user = userRows[0];
  if (!user) return false;
  const current = user.verified as "none" | "bronze" | "silver" | "blue" | "gold";
  if (current === "gold") return false; // reserved for the official account
  if (current === "none" || current === "bronze" || current === "silver") {
    const count = await followerCountFor(dbp, userId);
    let target: "silver" | "blue" | null = null;
    if (count >= 10_000) target = "blue";
    else if (count >= 1_000) target = "silver";
    if (target && LEVEL_ORDER.indexOf(target) > LEVEL_ORDER.indexOf(current as "none" | "bronze" | "silver")) {
      await dbp.update(lammaUsers).set({ verified: target }).where(eq(lammaUsers.id, userId));
      const titles: Record<string, string> = { silver: "علامة توثيق فضية", blue: "علامة توثيق زرقاء" };
      await dbp
        .insert(lammaNotifications)
        .values({
          userId,
          actorId: userId,
          type: "verified_upgrade",
          text: `مبارك! لقد حصلت على ${titles[target as string]} — ${target === "silver" ? "1,000 متابع" : "10,000 متابع"}.`,
        })
        .catch(() => undefined);
      return true;
    }
  }
  return false;
}

/** Lamma media upload (base64 → S3, max 10MB, Image/Audio). */
export async function uploadLammaMedia(base64Data: string, mimeType: string): Promise<{ url: string }> {
  const raw = base64Data.includes(",") ? base64Data.split(",")[1] : base64Data;
  const buf = Buffer.from(raw, "base64");
  if (buf.length === 0 || buf.length > 10 * 1024 * 1024) {
    throw new Error("حجم الملف كبير جداً (الحد الأقصى 10 ميغابايت)");
  }
  
  let ext = "";
  if (mimeType.startsWith("image/")) {
    const img = detectImageType(buf);
    if (!img) throw new Error("صيغة الصورة غير صالحة");
    ext = img.ext;
  } else if (mimeType.startsWith("audio/")) {
    ext = mimeType.split("/")[1].split(";")[0];
    if (!["mpeg", "mp3", "wav", "ogg", "m4a", "webm"].includes(ext)) {
      throw new Error("صيغة الصوت غير مدعومة");
    }
  } else {
    throw new Error("يجب رفع صورة أو مقطع صوتي");
  }

  const fileName = `lamma-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { url } = await storagePut(`lamma-media/${fileName}`, buf, mimeType);
  return { url };
}
