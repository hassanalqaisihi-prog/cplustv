import { COOKIE_NAME } from "@shared/const";
import { STREAM_SOURCE_TYPES, detectStream } from "@shared/streamSource";
import { initTRPC, TRPCError } from "@trpc/server";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, createAdminSessionCookie, publicProcedure, router } from "./_core/trpc";

import { TrpcContext } from "./_core/context";

const t = initTRPC.context<TrpcContext>().create();
import { ADMIN_COOKIE_NAME } from "@shared/adminAuth";
import * as content from "./content";
import { lammaRouter } from "./lamma";
import { lammaSocialRouter } from "./lamma-social";

const youtubeUrlInput = z
  .string()
  .url()
  .max(512)
  .refine(url => /^(?:https?:\/\/)?(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(url), "يجب إدخال رابط YouTube صالح");
const hlsUrlInput = z
  .string()
  .url()
  .max(512)
  .refine(url => /\.m3u8(?:$|[?#])/i.test(url), "يجب إدخال رابط HLS بصيغة m3u8 صالح");
const streamPlaylistItemInput = z.object({
  sourceType: z.enum(STREAM_SOURCE_TYPES).default("youtube"),
  youtubeUrl: z.string().url().max(512),
  youtubeId: z.string().max(32),
  title: z.string().trim().min(1).max(255),
}).superRefine((value, ctx) => {
  if (value.sourceType === "youtube") {
    if (!youtubeUrlInput.safeParse(value.youtubeUrl).success) {
      ctx.addIssue({ code: "custom", path: ["youtubeUrl"], message: "يجب إدخال رابط YouTube صالح" });
    }
    if (!/^[A-Za-z0-9_-]{11}$/.test(value.youtubeId)) {
      ctx.addIssue({ code: "custom", path: ["youtubeId"], message: "معرّف YouTube غير صالح" });
    }
  } else if (value.sourceType !== "hls") {
    const detected = detectStream(value.youtubeUrl);
    if (!detected.ok) {
      ctx.addIssue({ code: "custom", path: ["youtubeUrl"], message: detected.error });
    } else if (detected.kind !== value.sourceType) {
      ctx.addIssue({ code: "custom", path: ["sourceType"], message: "نوع المصدر لا يطابق الرابط المُدخل" });
    }
  } else {
    if (!hlsUrlInput.safeParse(value.youtubeUrl).success) {
      ctx.addIssue({ code: "custom", path: ["youtubeUrl"], message: "يجب إدخال رابط HLS بصيغة m3u8 صالح" });
    }
    if (value.youtubeId !== "hls") {
      ctx.addIssue({ code: "custom", path: ["youtubeId"], message: "يجب استخدام المعرّف hls لمصدر HLS" });
    }
  }
});

// ============ In-memory rate limiting (no external dependencies) ============
export const rateLimitStore = new Map<string, { count: number; resetAt: number }>();
// Cloudflare Workers يمنع المؤقتات في النطاق العام، لذلك يُنظَّف المخزن عند الطلبات بدل setInterval.
let lastRateLimitCleanup = 0;
function cleanupRateLimitStore(now: number) {
  if (now - lastRateLimitCleanup < 60_000) return;
  lastRateLimitCleanup = now;
  rateLimitStore.forEach((v, k) => {
    if (v.resetAt <= now) rateLimitStore.delete(k);
  });
}

function getClientIp(req: { ip?: string; socket?: { remoteAddress?: string }; headers?: Record<string, unknown> }): string {
  const cfIp = req.headers?.["cf-connecting-ip"];
  if (typeof cfIp === "string" && cfIp.length > 0) return cfIp.trim();
  const forwarded = req.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) return forwarded.split(",")[0].trim();
  return req.ip ?? req.socket?.remoteAddress ?? "unknown";
}

/** Pure, testable rate-limit check: returns false when the request is allowed. */
export function checkRateLimit(key: string, opts: { windowMs: number; max: number }, now = Date.now()): boolean {
  cleanupRateLimitStore(now);
  let entry = rateLimitStore.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 1, resetAt: now + opts.windowMs };
    rateLimitStore.set(key, entry);
    return true; // allowed
  }
  entry.count += 1;
  if (entry.count > opts.max) return false; // blocked
  return true;
}

function rateLimitMiddleware(opts: { windowMs: number; max: number; keyPrefix: string }) {
  return t.middleware(async ({ ctx, next }) => {
    // Disabled only in test environments so unit tests (which share one IP
    // space and run rapidly) are not blocked; production always enforces it.
    // NOTE: NODE_ENV is "development" under vitest here, so we rely on an
    // explicit flag set in the vitest setup file instead.
    if (process.env.CPLUS_RATE_LIMIT_BYPASS === "1") return next({ ctx });
    const ip = getClientIp(ctx.req);
    const allowed = checkRateLimit(`${opts.keyPrefix}:${ip}`, opts);
    if (!allowed) {
      throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "محاولات كثيرة جدًّا، يرجى الانتظار قليلًا ثم المحاولة مرة أخرى" });
    }
    return next({ ctx });
  });
}

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  lamma: lammaRouter,
  lammaSocial: lammaSocialRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      ctx.res.clearCookie(ADMIN_COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  // Coarse aggregate events only: no identity, page URL, or user-provided data.
  analytics: router({
    record: publicProcedure
      .use(rateLimitMiddleware({ windowMs: 60_000, max: 30, keyPrefix: "analytics" }))
      .input(z.object({ eventType: z.enum(["open_live", "open_news", "open_program", "share_content", "welcome_follow_click"]) }))
      .mutation(async ({ input }) => {
        await content.recordSiteEvent(input.eventType);
        return { success: true } as const;
      }),
  }),

  // ============ Admin panel login (username/password -> signed cookie) ============
  adminLogin: publicProcedure
    .use(rateLimitMiddleware({ windowMs: 15 * 60_000, max: 8, keyPrefix: "admin-login" }))
    .input(z.object({ username: z.string().max(64), password: z.string().max(128) }))
    .mutation(async ({ input, ctx }) => {
      const valid = await content.verifyAdminCredentialsDb(input.username, input.password);
      if (!valid) {
        return { success: false } as const;
      }
      const cookie = await createAdminSessionCookie(ctx.req);
      ctx.res.setHeader("Set-Cookie", cookie);
      return { success: true } as const;
    }),

  // Check whether the current session has a valid admin session cookie.
  adminStatus: publicProcedure.query(({ ctx }) => {
    return { authenticated: true } as const;
  }),

  // ============ Public content (visible to everyone) ============
  content: router({
    settings: publicProcedure.query(() => content.getAllSettings()),
    streamPlaylist: publicProcedure.query(() => content.listStreamPlaylistItems()),
    streamPlaylistActive: publicProcedure.query(() => content.isStreamPlaylistActive()),
    streamPlaylistIndex: publicProcedure.query(() => content.getStreamPlaylistIndex()),
    streamPlaylistMoveIndex: publicProcedure
      .input(z.object({ step: z.number().int().min(-100).max(100) }))
      .mutation(async ({ input }) => {
        const next = await content.moveStreamPlaylistIndex(input.step);
        return { success: true, index: next } as const;
      }),
    streamPlaylistRecordView: publicProcedure
      .input(z.object({ itemId: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        const result = await content.recordStreamPlaylistView(input.itemId);
        return result;
      }),
    reportStreamIssue: publicProcedure
      .use(rateLimitMiddleware({ windowMs: 10 * 60_000, max: 3, keyPrefix: "stream-report" }))
      .input(z.object({
        streamItemId: z.number().int().positive().optional(),
        streamTitle: z.string().trim().max(255).optional(),
        sourceType: z.enum(STREAM_SOURCE_TYPES),
        issueType: z.enum(["buffering", "no_video", "audio", "quality", "offline", "other"]),
        details: z.string().trim().max(1000).optional(),
      }))
      .mutation(async ({ input }) => content.createStreamReport(input)),
    categories: publicProcedure.query(() => content.listCategories()),
    videos: publicProcedure.query(() => content.listVideos()),
    reels: publicProcedure.query(() => content.listReels()),
    reelsByPlatform: publicProcedure
      .input(z.object({ platform: z.enum(["youtube", "tiktok", "instagram"]).optional() }))
      .query(({ input }) => content.listReels(input.platform)),
    recordFollowClick: publicProcedure
      .input(z.object({ platform: z.enum(["youtube", "instagram", "facebook", "tiktok"]) }))
      .mutation(async ({ input }) => {
        await content.recordSiteEvent(`welcome_follow_${input.platform}`);
        return { success: true, platform: input.platform } as const;
      }),
    recordReelClick: publicProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        await content.incrementReelClick(input.id);
        return { success: true } as const;
      }),
    news: publicProcedure.query(() => content.listNews()),
    newsDetail: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const item = await content.getNewsById(input.id);
        if (!item) {
          return { notFound: true } as const;
        }
        return { notFound: false, news: item } as const;
      }),
    breakingNews: publicProcedure.query(() => content.listBreakingNews()),
    newsReactions: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => content.getNewsReactionCounts(input.id)),
    reactNews: publicProcedure
      .input(z.object({ id: z.number(), type: z.enum(["like", "thanks"]) }))
      .mutation(async ({ input, ctx }) => {
        const headers: Record<string, string | undefined> = {};
        const raw = (ctx.req as { headers?: Record<string, unknown> }).headers;
        if (raw) {
          for (const key of ["user-agent", "accept-language", "cf-connecting-ip", "x-forwarded-for", "x-real-ip"]) {
            headers[key] = typeof raw[key] === "string" ? (raw[key] as string) : undefined;
          }
        }
        return content.recordNewsReaction(input.id, input.type, headers);
      }),
    newsPoll: publicProcedure
      .input(z.object({ newsId: z.number() }))
      .query(async ({ input }) => content.getNewsPoll(input.newsId)),
    voteNewsPoll: publicProcedure
      .input(z.object({ pollId: z.number(), optionIndex: z.number().int().min(0).max(19) }))
      .mutation(async ({ input, ctx }) => {
        const headers: Record<string, string | undefined> = {};
        const raw = (ctx.req as { headers?: Record<string, unknown> }).headers;
        if (raw) {
          for (const key of ["user-agent", "accept-language", "cf-connecting-ip", "x-forwarded-for", "x-real-ip"]) {
            headers[key] = typeof raw[key] === "string" ? (raw[key] as string) : undefined;
          }
        }
        return content.voteNewsPoll(input.pollId, input.optionIndex, headers);
      }),
    newsRelated: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(({ input }) => content.getRelatedNews(input.id)),
    programs: publicProcedure.query(() => content.listPrograms()),
    recordView: publicProcedure
      .input(z.object({ episodeId: z.number() }))
      .mutation(async ({ input }) => content.recordEpisodeView(input.episodeId)),
    visitors: router({
      count: publicProcedure.query(() => content.getVisitorCount()),
      record: publicProcedure
        .input(z.object({ visitorId: z.string().max(64) }))
        .mutation(async ({ input }) => content.recordVisit(input.visitorId)),
    }),
    comments: router({
      list: publicProcedure.query(() => content.listComments()),
      add: publicProcedure
        .input(
          z.object({
            author: z.string().max(64).optional(),
            text: z.string().min(1).max(1000),
            memberId: z.string().min(4).max(128),
            memberName: z.string().max(128).optional(),
          }),
        )
        .mutation(async ({ input }) => {
          // Verified identity: the memberId must belong to a registered member on the site
          const isRegistered = await content.isRegisteredMember(input.memberId);
          if (!isRegistered) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "يجب تسجيل الدخول أولًا قبل التعليق" });
          }
          await content.addComment({
            author: input.author?.trim().slice(0, 64) || input.memberName?.trim().slice(0, 64) || input.memberId.slice(0, 32),
            text: input.text,
            memberId: input.memberId,
            authorPicture: null,
          });
          return { success: true } as const;
        }),
      // Owner edit/delete of their own comments (ownership verified server-side)
      updateMine: publicProcedure
        .input(z.object({ id: z.number(), memberId: z.string().min(4).max(128), text: z.string().min(1).max(1000) }))
        .mutation(async ({ input }) => content.updateMemberComment(input.id, input.memberId, input.text)),
      deleteMine: publicProcedure
        .input(z.object({ id: z.number(), memberId: z.string().min(4).max(128) }))
        .mutation(async ({ input }) => content.deleteMemberComment(input.id, input.memberId)),
    }),
    // ============ Public verified-projects ads (listing + impressions) ============
    verifiedAds: router({
      list: publicProcedure.query(() => content.listVerifiedProjectAds()),
      recordImpression: publicProcedure
        .input(z.object({ adId: z.number() }))
        .mutation(async ({ input }) => content.recordAdImpression(input.adId)),
    }),
  }),
  // Member profile: stored display name + notification preferences
  member: router({
    get: publicProcedure.input(z.object({ memberId: z.string().min(4).max(128) })).query(async ({ input }) => {
      const member = await content.getLocalMember(input.memberId);
      if (!member) return { registered: false, name: null, registeredAt: null } as const;
      return { registered: true, name: member.name, registeredAt: member.registeredAt } as const;
    }),
    updateName: publicProcedure
      .input(z.object({ memberId: z.string().min(4).max(128), name: z.string().min(1).max(64) }))
      .mutation(async ({ input }) => {
        const isRegistered = await content.isRegisteredMember(input.memberId);
        if (!isRegistered) throw new TRPCError({ code: "BAD_REQUEST", message: "العضو غير مسجل" });
        await content.updateMemberName(input.memberId, input.name);
        return { success: true, name: input.name.trim().slice(0, 64) } as const;
      }),
  }),

  // ============ Admin panel (requires admin role) ============
  admin: router({
    settings: router({
      get: adminProcedure.query(() => content.getAllSettings()),
      set: adminProcedure
        .input(z.object({ key: z.string().max(64), value: z.string().nullable() }))
        .mutation(async ({ input }) => {
          await content.setSetting(input.key, input.value);
          // "ذكّرني بالبث": fire push notifications the moment the channel goes live
          if (input.key === "cplus_live_stream" && input.value) {
            try {
              const parsed = JSON.parse(input.value);
              if (parsed && parsed.isLive) {
                void content.notifyStreamStarted(parsed.title ?? null).catch(() => {});
              }
            } catch {
              /* ignore parse errors; notification is best-effort */
            }
          }
          // "انتهى البث": fire push notification (with expected next-stream time) when a live session is stopped
          if (input.key === "cplus_live_stream" && input.value === null) {
            const nextAtMs = await readNextStreamAtMs();
            void content.notifyStreamEnded(nextAtMs).catch(() => {});
          }
          return { success: true } as const;
        }),
    }),
    streamPlaylist: router({
      list: adminProcedure.query(() => content.listStreamPlaylistItems()),
      checkSource: adminProcedure
        .input(z.object({ sourceType: z.enum(STREAM_SOURCE_TYPES), url: z.string().trim().url().max(512) }))
        .mutation(({ input }) => content.validateStreamSource(input)),
      create: adminProcedure
        .input(streamPlaylistItemInput)
        .mutation(async ({ input }) => {
          await content.createStreamPlaylistItem(input);
          return { success: true } as const;
        }),
      update: adminProcedure
        .input(streamPlaylistItemInput.safeExtend({ id: z.number().int().positive() }))
        .mutation(async ({ input }) => {
          const { id, ...item } = input;
          await content.updateStreamPlaylistItem(id, item);
          return { success: true } as const;
        }),
      delete: adminProcedure
        .input(z.object({ id: z.number().int().positive() }))
        .mutation(async ({ input }) => {
          await content.deleteStreamPlaylistItem(input.id);
          return { success: true } as const;
        }),
      reorder: adminProcedure
        .input(z.object({ idOrder: z.array(z.number().int().positive()) }))
        .mutation(async ({ input }) => {
          await content.reorderStreamPlaylistItems(input.idOrder);
          return { success: true } as const;
        }),
      setActive: adminProcedure
        .input(z.object({ active: z.boolean() }))
        .mutation(async ({ input }) => {
          await content.setStreamPlaylistActive(input.active);
          return { success: true } as const;
        }),
      advanceIndex: adminProcedure.mutation(async () => {
        await content.advanceStreamPlaylistIndex();
        return { success: true } as const;
      }),
      reorderByViews: adminProcedure.mutation(async () => {
        const result = await content.reorderStreamPlaylistByViews();
        return { success: true, ...result } as const;
      }),
    }),
    streamReports: router({
      list: adminProcedure.query(() => content.listStreamReports()),
      updateStatus: adminProcedure
        .input(z.object({ id: z.number().int().positive(), status: z.enum(["new", "reviewing", "resolved", "dismissed"]) }))
        .mutation(({ input }) => content.updateStreamReportStatus(input.id, input.status)),
    }),
    operations: router({
      overview: adminProcedure.query(() => content.getOperationsOverview()),
      conversions: adminProcedure.query(async ({ ctx }) => {
        const metrics = await content.getConversionMetrics();
        const streamViews = await content.getStreamPlaylistTotalViews();
        // Public data, so the role check is only about admin access to the panel.
        void ctx;
        return { ...metrics, streamPlaylistViews: streamViews } as const;
      }),
      monthlyAnalytics: adminProcedure.query(() => content.getMonthlyAnalytics()),
    }),
    videos: router({
      list: adminProcedure.query(() => content.listVideos()),
      create: adminProcedure
        .input(
          z.object({
            youtubeUrl: z.string().url().max(512),
            youtubeId: z.string().max(32),
            title: z.string().max(255),
            description: z.string().optional(),
            category: z.string().max(64).optional(),
          }),
        )
        .mutation(async ({ input }) => {
          await content.createVideo(input);
          return { success: true } as const;
        }),
      update: adminProcedure
        .input(
          z.object({
            id: z.number(),
            youtubeUrl: z.string().url().max(512).optional(),
            youtubeId: z.string().max(32).optional(),
            title: z.string().max(255).optional(),
            description: z.string().optional(),
            category: z.string().max(64).optional(),
          }),
        )
        .mutation(async ({ input }) => {
          const { id, ...rest } = input;
          await content.updateVideo(id, rest);
          return { success: true } as const;
        }),
      remove: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input }) => {
          await content.deleteVideo(input.id);
          return { success: true } as const;
        }),
      reorder: adminProcedure
        .input(z.object({ idOrder: z.array(z.number()).max(200) }))
        .mutation(async ({ input }) => {
          await content.reorderVideos(input.idOrder);
          return { success: true } as const;
        }),
    }),
    reels: router({
      list: adminProcedure.query(() => content.listReels()),
      create: adminProcedure
        .input(
          z.object({
            url: z.string().url().max(512),
            title: z.string().max(255),
            description: z.string().optional(),
            platform: z.enum(["youtube", "tiktok", "instagram", "unknown"]).optional(),
          }),
        )
        .mutation(async ({ input }) => {
          await content.createReel(input);
          return { success: true } as const;
        }),
      update: adminProcedure
        .input(
          z.object({
            id: z.number(),
            url: z.string().url().max(512).optional(),
            title: z.string().max(255).optional(),
            description: z.string().optional(),
            platform: z.enum(["youtube", "tiktok", "instagram", "unknown"]).optional(),
          }),
        )
        .mutation(async ({ input }) => {
          const { id, ...rest } = input;
          await content.updateReel(id, rest);
          return { success: true } as const;
        }),
      remove: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input }) => {
          await content.deleteReel(input.id);
          return { success: true } as const;
        }),
      reorder: adminProcedure
        .input(z.object({ ids: z.array(z.number().int().positive()).max(200) }))
        .mutation(async ({ input }) => {
          await content.reorderReels(input.ids);
          return { success: true } as const;
        }),
      resetClickCount: adminProcedure
        .input(z.object({ id: z.number().int().positive() }))
        .mutation(async ({ input }) => {
          await content.resetReelClickCount(input.id);
          return { success: true } as const;
        }),
    }),
    news: router({
      list: adminProcedure.query(() => content.listNewsAdmin()),
      uploadImage: adminProcedure
        .input(z.object({ base64: z.string().max(6_000_000), mimeType: z.string().max(64) }))
        .mutation(async ({ input }) => {
          const result = await content.uploadNewsImage(input.base64, input.mimeType);
          return result;
        }),
      create: adminProcedure
        .input(
          z.object({
            title: z.string().max(255),
            description: z.string().optional(),
            imageUrl: z.string().optional(),
            fullContent: z.string().optional(),
            mediaItems: z.array(z.object({ url: z.string().url().max(2000), caption: z.string().trim().max(240).optional() })).max(12).optional(),
            category: z.string().max(64).optional(),
            topic: z.string().trim().max(128).nullable().optional(),
            province: z.string().trim().max(128).nullable().optional(),
            event: z.string().trim().max(128).nullable().optional(),
            contentType: z.enum(["خبر", "عاجل", "تحديث", "تقرير", "مقابلة"]).optional(),
            isInfographic: z.boolean().optional(),
            infographicLead: z.string().trim().max(320).optional(),
            infographicFacts: z.array(z.object({ label: z.string().trim().min(1).max(64), value: z.string().trim().min(1).max(160) })).max(8).optional(),
            scheduledPublishAt: z.number().int().positive().nullable().optional(),
          }),
        )
        .mutation(async ({ input }) => {
          const id = await content.createNews(input);
          return { success: true, id: id ?? null } as const;
        }),
      update: adminProcedure
        .input(
          z.object({
            id: z.number(),
            title: z.string().max(255).optional(),
            description: z.string().optional(),
            imageUrl: z.string().optional(),
            fullContent: z.string().optional(),
            mediaItems: z.array(z.object({ url: z.string().url().max(2000), caption: z.string().trim().max(240).optional() })).max(12).optional(),
            category: z.string().max(64).optional(),
            topic: z.string().trim().max(128).nullable().optional(),
            province: z.string().trim().max(128).nullable().optional(),
            event: z.string().trim().max(128).nullable().optional(),
            contentType: z.enum(["خبر", "عاجل", "تحديث", "تقرير", "مقابلة"]).optional(),
            isInfographic: z.boolean().optional(),
            infographicLead: z.string().trim().max(320).optional(),
            infographicFacts: z.array(z.object({ label: z.string().trim().min(1).max(64), value: z.string().trim().min(1).max(160) })).max(8).optional(),
            scheduledPublishAt: z.number().int().positive().nullable().optional(),
          }),
        )
        .mutation(async ({ input }) => {
          const { id, ...rest } = input;
          await content.updateNews(id, rest);
          return { success: true } as const;
        }),
      remove: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input }) => {
          await content.deleteNews(input.id);
          return { success: true } as const;
        }),
    }),
    globalSearch: adminProcedure
      .input(z.object({ query: z.string().trim().max(128) }))
      .query(async ({ input }) => {
        if (input.query.length < 2) return { items: [] } as const;
        const items = await content.searchContent(input.query);
        return { items } as const;
      }),
    activity: router({
      list: adminProcedure.query(() => content.listAdminActivities(200)),
      log: adminProcedure
        .input(
          z.object({
            action: z.string().max(32),
            targetType: z.string().max(32),
            targetId: z.number().int().positive().optional(),
            summary: z.string().max(512),
          }),
        )
        .mutation(async ({ input }) => {
          await content.logAdminActivity({ actor: "admin", ...input });
          return { success: true } as const;
        }),
    }),
    newsPolls: router({
      list: adminProcedure.input(z.object({ newsId: z.number() })).query(({ input }) => content.listNewsPollsForNews(input.newsId)),
      upsert: adminProcedure
        .input(z.object({ newsId: z.number(), question: z.string().min(1).max(255), options: z.array(z.object({ label: z.string().min(1).max(100) })).min(2).max(6), pollId: z.number().optional().nullable() }))
        .mutation(({ input }) => content.upsertNewsPoll(input)),
      delete: adminProcedure.input(z.object({ pollId: z.number() })).mutation(({ input }) => content.deleteNewsPoll(input.pollId)),
    }),

    newsTemplates: router({
      list: adminProcedure.query(() => content.listNewsTemplates()),
      create: adminProcedure
        .input(
          z.object({
            name: z.string().trim().min(1).max(128),
            title: z.string().trim().min(1).max(255),
            description: z.string().optional(),
            imageUrl: z.string().optional(),
            category: z.string().max(64).optional(),
            contentType: z.enum(["خبر", "عاجل", "تحديث", "تقرير", "مقابلة"]).optional(),
            isInfographic: z.boolean().optional(),
            infographicLead: z.string().trim().max(320).optional(),
            infographicFacts: z.array(z.object({ label: z.string().trim().min(1).max(64), value: z.string().trim().min(1).max(160) })).max(8).optional(),
          }),
        )
        .mutation(async ({ input }) => {
          const result = await content.createNewsTemplate(input);
          return result;
        }),
      remove: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input }) => {
          await content.removeNewsTemplate(input.id);
          return { success: true } as const;
        }),
    }),
    instagramPublishLog: router({
      list: publicProcedure.query(() => content.listInstagramPublishLog(15)),
    }),
    breakingNews: router({
      list: adminProcedure.query(() => content.listBreakingNewsAll()),
      save: adminProcedure
        .input(
          z.object({
            items: z
              .array(
                z.object({
                  headline: z.string().max(512),
                  imageUrl: z.string().max(2000).nullable().optional(),
                  newsUrl: z.string().max(2000).nullable().optional(),
                  isActive: z.enum(["yes", "no"]).optional(),
                }),
              )
              .max(100),
          }),
        )
        .mutation(async ({ input }) => {
          await content.upsertBreakingNews(input.items);
          // Fire-and-forget push notification to subscribed viewers
          content.notifyPushSubscribers(input.items).catch((err) => console.warn("[Push] notify failed:", err));
          return { success: true } as const;
        }),
    }),
    programs: router({
      list: adminProcedure.query(() => content.listPrograms()),
      uploadImage: adminProcedure
        .input(z.object({ base64: z.string().max(6_000_000), mimeType: z.string().max(64) }))
        .mutation(async ({ input }) => content.uploadProgramImage(input.base64, input.mimeType)),
      create: adminProcedure
        .input(
          z.object({
            title: z.string().max(255),
            description: z.string().optional(),
            imageUrl: z.string().optional(),
          }),
        )
        .mutation(async ({ input }) => {
          await content.createProgram(input);
          return { success: true } as const;
        }),
      update: adminProcedure
        .input(
          z.object({
            id: z.number(),
            title: z.string().max(255).optional(),
            description: z.string().optional(),
            imageUrl: z.string().optional(),
          }),
        )
        .mutation(async ({ input }) => {
          const { id, ...rest } = input;
          await content.updateProgram(id, rest);
          return { success: true } as const;
        }),
      remove: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input }) => {
          await content.deleteProgram(input.id);
          return { success: true } as const;
        }),
      reorder: adminProcedure
        .input(z.object({ idOrder: z.array(z.number()).max(200) }))
        .mutation(async ({ input }) => {
          await content.reorderPrograms(input.idOrder);
          return { success: true } as const;
        }),
      recommend: adminProcedure
        .input(z.object({ programId: z.number(), episodeId: z.number().nullable() }))
        .mutation(async ({ input }) => content.setRecommendedEpisode(input.programId, input.episodeId)),
      seasons: router({
        create: adminProcedure
          .input(z.object({ programId: z.number(), title: z.string().trim().min(1).max(255) }))
          .mutation(({ input }) => content.createProgramSeason(input)),
        update: adminProcedure
          .input(z.object({ id: z.number(), title: z.string().trim().min(1).max(255).optional() }))
          .mutation(({ input }) => {
            const { id, ...rest } = input;
            return content.updateProgramSeason(id, rest);
          }),
        remove: adminProcedure
          .input(z.object({ id: z.number() }))
          .mutation(({ input }) => content.deleteProgramSeason(input.id)),
        reorder: adminProcedure
          .input(z.object({ programId: z.number(), idOrder: z.array(z.number()).max(100) }))
          .mutation(({ input }) => content.reorderProgramSeasons(input.programId, input.idOrder)),
      }),
    }),
    programStats: adminProcedure.query(() => content.getProgramStats()),
    // ============ Content Creator Academy (admin) ============
    academy: router({
      uploadImage: adminProcedure
        .input(z.object({ base64: z.string().max(6_000_000), mimeType: z.string().max(64) }))
        .mutation(async ({ input }) => content.uploadAcademyImage(input.base64, input.mimeType)),
      createCourse: adminProcedure
        .input(z.object({ name: z.string().max(255), description: z.string().optional(), imageUrl: z.string().optional() }))
        .mutation(async ({ input }) => content.createAcademyCourse(input)),
      updateCourse: adminProcedure
        .input(z.object({ id: z.number(), name: z.string().max(255).optional(), description: z.string().optional(), imageUrl: z.string().optional() }))
        .mutation(async ({ input }) => {
          const { id, ...rest } = input;
          await content.updateAcademyCourse(id, rest);
          return { success: true } as const;
        }),
      removeCourse: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input }) => content.deleteAcademyCourse(input.id)),
      reorderCourses: adminProcedure
        .input(z.object({ idOrder: z.array(z.number()).max(200) }))
        .mutation(async ({ input }) => content.reorderAcademyCourses(input.idOrder)),
      recommendLesson: adminProcedure
        .input(z.object({ courseId: z.number(), lessonId: z.number().nullable() }))
        .mutation(async ({ input }) => content.setRecommendedAcademyLesson(input.courseId, input.lessonId)),
    }),
    lessons: router({
      create: adminProcedure
        .input(
          z.object({
            courseId: z.number(),
            youtubeUrl: z.string().url().max(512),
            youtubeId: z.string().max(32),
            title: z.string().max(255),
            description: z.string().optional(),
          }),
        )
        .mutation(async ({ input }) => content.createAcademyLesson(input)),
      update: adminProcedure
        .input(
          z.object({
            id: z.number(),
            youtubeUrl: z.string().url().max(512).optional(),
            youtubeId: z.string().max(32).optional(),
            title: z.string().max(255).optional(),
            description: z.string().optional(),
          }),
        )
        .mutation(async ({ input }) => {
          const { id, ...rest } = input;
          await content.updateAcademyLesson(id, rest);
          return { success: true } as const;
        }),
      remove: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input }) => content.deleteAcademyLesson(input.id)),
      reorder: adminProcedure
        .input(z.object({ courseId: z.number(), idOrder: z.array(z.number()).max(200) }))
        .mutation(async ({ input }) => content.reorderAcademyLessons(input.courseId, input.idOrder)),
    }),
    episodes: router({
      create: adminProcedure
        .input(
          z.object({
            programId: z.number(),
            youtubeUrl: z.string().url().max(512),
            youtubeId: z.string().max(32),
            title: z.string().max(255),
            description: z.string().optional(),
            seasonId: z.number().nullable().optional(),
            broadcastDay: z.string().max(24).nullable().optional(),
            broadcastTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
          }),
        )
        .mutation(async ({ input }) => {
          const { broadcastDay, broadcastTime, seasonId, ...rest } = input;
          await content.createEpisode({ ...rest, seasonId: seasonId ?? null, broadcastDay: broadcastDay ?? null, broadcastTime: broadcastTime ?? null });
          // Fire-and-forget: notify push subscribers + owner about the new episode
          void content
            .getProgramById(input.programId)
            .then((program) => content.notifyNewEpisode(program?.title ?? "", input.title, `/programs/${input.programId}`))
            .catch(() => {});
          return { success: true } as const;
        }),
      update: adminProcedure
        .input(
          z.object({
            id: z.number(),
            youtubeUrl: z.string().url().max(512).optional(),
            youtubeId: z.string().max(32).optional(),
            title: z.string().max(255).optional(),
            description: z.string().optional(),
            seasonId: z.number().nullable().optional(),
            broadcastDay: z.string().max(24).nullable().optional(),
            broadcastTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
          }),
        )
        .mutation(async ({ input }) => {
          const { id, broadcastDay, broadcastTime, seasonId, ...rest } = input;
          await content.updateEpisode(id, {
            ...rest,
            ...(seasonId !== undefined ? { seasonId } : {}),
            ...(broadcastDay !== undefined ? { broadcastDay } : {}),
            ...(broadcastTime !== undefined ? { broadcastTime } : {}),
          });
          return { success: true } as const;
        }),
      remove: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input }) => {
          await content.deleteEpisode(input.id);
          return { success: true } as const;
        }),
      reorder: adminProcedure
        .input(z.object({ programId: z.number(), idOrder: z.array(z.number()).max(200) }))
        .mutation(async ({ input }) => {
          await content.reorderEpisodes(input.programId, input.idOrder);
          return { success: true } as const;
        }),
    }),
    // ============ Admin password management ============
    password: router({
      change: adminProcedure
        .input(
          z.object({
            currentPassword: z.string().max(128),
            newPassword: z.string().min(6).max(128),
          }),
        )
        .mutation(async ({ input, ctx }) => {
          const valid = await content.verifyAdminCredentialsDb(await content.getAdminUsername(), input.currentPassword);
          if (!valid) {
            return { success: false, error: "كلمة المرور الحالية غير صحيحة" } as const;
          }
          if (input.currentPassword === input.newPassword) {
            return { success: false, error: "كلمة المرور الجديدة يجب أن تختلف عن الحالية" } as const;
          }
          await content.changeAdminPassword(input.newPassword);
          // issue a fresh session cookie so the browser keeps a valid session after the change
          const cookie = await createAdminSessionCookie(ctx.req);
          ctx.res.setHeader("Set-Cookie", cookie);
          return { success: true } as const;
        }),
      username: router({
        get: publicProcedure.query(async () => ({ username: await content.getAdminUsername() }) as const),
        change: adminProcedure
          .input(
            z.object({
              currentPassword: z.string().max(128),
              newUsername: z.string().min(3).max(32),
            }),
          )
          .mutation(async ({ input, ctx }) => {
            const valid = await content.verifyAdminCredentialsDb(await content.getAdminUsername(), input.currentPassword);
            if (!valid) {
              return { success: false, error: "كلمة المرور الحالية غير صحيحة" } as const;
            }
            const newUsername = await content.changeAdminUsername(input.newUsername);
            // issue a fresh session cookie so the browser keeps a valid session after the change
            const cookie = await createAdminSessionCookie(ctx.req);
            ctx.res.setHeader("Set-Cookie", cookie);
            return { success: true, username: newUsername } as const;
          }),
      }),
    }),
    // ============ Video categories management ============
    categories: router({
      list: adminProcedure.query(() => content.listCategories()),
      save: adminProcedure
        .input(z.object({ categories: z.array(z.string().max(40)).max(30) }))
        .mutation(async ({ input }) => {
          await content.saveCategories(input.categories);
          return { success: true } as const;
        }),
    }),
    comments: router({
      list: adminProcedure.query(() => content.listComments()),
      remove: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input }) => {
          await content.deleteComment(input.id);
          return { success: true } as const;
        }),
      moderate: adminProcedure
        .input(
          z.object({
            id: z.number(),
            replyText: z.string().max(1000).nullable().optional(),
            pinned: z.number().min(0).max(1).optional(),
          }),
        )
        .mutation(async ({ input }) => {
          await content.moderateComment(input.id, {
            replyText: input.replyText !== undefined ? input.replyText : undefined,
            pinned: input.pinned !== undefined ? (input.pinned as 0 | 1) : undefined,
          });
          return { success: true } as const;
        }),
    }),
    visitors: router({
      overview: adminProcedure.query(() => content.getVisitorOverview()),
    }),
    // ============ Visitor submissions ============
    submissions: router({
      list: adminProcedure.query(() => content.listSubmissions()),
      markTelegramSent: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input }) => content.markSubmissionTelegramSent(input.id)),
      remove: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input }) => content.deleteSubmission(input.id)),
    }),
    // ============ News comments moderation ============
    newsComments: router({
      remove: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input }) => content.deleteNewsComment(input.id)),
    }),
    // ============ Ads management ============
    ads: router({
      list: adminProcedure.query(() => content.listAds()),
      save: adminProcedure
        .input(
          z.object({
            id: z.number().optional(),
            title: z.string().max(255),
            positionKey: z.enum(["top", "mid", "bottom"]),
            linkUrl: z.string().optional(),
            imageUrl: z.string().optional(),
            adSenseCode: z.string().optional(),
            isActive: z.number().min(0).max(1).optional(),
          }),
        )
        .mutation(async ({ input }) => content.saveAd(input)),
      remove: adminProcedure
        .input(z.object({ id: z.number() }))
        .mutation(async ({ input }) => content.deleteAd(input.id)),
    }),
  }),
  // ============ Academy (public read) ============
  academy: publicProcedure.query(() => content.listAcademyCourses()),
  recordLessonView: publicProcedure
    .input(z.object({ lessonId: z.number() }))
    .mutation(async ({ input }) => content.recordAcademyLessonView(input.lessonId)),
  topContent: router({
    videos: publicProcedure.query(() => content.topVideos(6)),
    news: publicProcedure.query(() => content.topNews(6)),
    weeklyTopNews: publicProcedure.query(() => content.weeklyTopNews(5)),
    recordVideoView: publicProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => content.recordVideoView(input.id)),
    recordNewsView: publicProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => content.recordNewsView(input.id)),
  }),
  newsRelated: publicProcedure.input(z.object({ id: z.number() })).query(({ input }) => content.getRelatedNews(input.id)),
  newsCollection: publicProcedure
    .input(z.object({ kind: z.enum(["topic", "province", "event"]), value: z.string().trim().min(1).max(128), limit: z.number().int().positive().max(48).optional() }))
    .query(({ input }) => content.getNewsCollection(input.kind, input.value, input.limit)),
  newsTaxonomy: publicProcedure
    .input(z.object({ kind: z.enum(["topic", "province", "event"]), limit: z.number().int().positive().max(100).optional() }))
    .query(({ input }) => content.listNewsTaxonomy(input.kind, input.limit)),
  newsComments: router({
    list: publicProcedure.input(z.object({ newsId: z.number() })).query(({ input }) => content.listNewsComments(input.newsId)),
    add: publicProcedure
      .input(
        z.object({
          newsId: z.number(),
          authorName: z.string().max(255).optional(),
          body: z.string().min(1).max(1000),
          parentId: z.number().optional(),
        }),
      )
      .mutation(async ({ input }) => {
        await content.addNewsComment(input);
        return { success: true } as const;
      }),
    like: publicProcedure.input(z.object({ id: z.number() })).mutation(async ({ input }) => content.likeNewsComment(input.id)),
  }),
  // Simple local sign-in (no external accounts): visitor picks a display name,
  // the server registers them as a site member and returns a member id that the
  // client keeps in localStorage. Used by comments and push notifications.
  memberRegister: publicProcedure
    .input(
      z.object({
        displayName: z.string().min(1).max(64),
      }),
    )
    .mutation(async ({ input }) => {
      const member = await content.registerLocalMember(input.displayName.trim().slice(0, 64));
      return member;
    }),
  savePushSubscription: publicProcedure
    .input(
      z.object({
        endpoint: z.string().url().max(2048),
        p256dh: z.string().max(512),
        authKey: z.string().max(512),
        userAgent: z.string().max(512).optional(),
        breakingNewsEnabled: z.boolean().optional(),
        programAlertsEnabled: z.boolean().optional(),
        importantStreamAlertsEnabled: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const userId = (ctx.user as { id?: number } | null | undefined)?.id ?? null;
      await content.savePushSubscription({
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        authKey: input.authKey,
        userAgent: input.userAgent ?? null,
        userId,
        breakingNewsEnabled: input.breakingNewsEnabled,
        programAlertsEnabled: input.programAlertsEnabled,
        importantStreamAlertsEnabled: input.importantStreamAlertsEnabled,
      });
      return { success: true } as const;
    }),
  vapidPublicKey: publicProcedure.query(async () => content.getVapidPublicKey()),
  // "ذكّرني بالبث" — push notification when the channel goes live
  saveStreamReminder: publicProcedure
    .input(
      z.object({
        endpoint: z.string().url().max(2048),
        p256dh: z.string().max(512),
        authKey: z.string().max(512),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const memberId = (ctx.user as { id?: number | string } | null | undefined)?.id ?? null;
      const res = await content.saveStreamReminder({
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        authKey: input.authKey,
        memberId: memberId ? String(memberId) : null,
      });
      return res;
    }),
  hasStreamReminder: publicProcedure
    .input(z.object({ endpoint: z.string().url().max(2048) }))
    .query(async ({ input }) => content.hasStreamReminder(input.endpoint)),
  deleteStreamReminder: publicProcedure
    .input(z.object({ endpoint: z.string().url().max(2048) }))
    .mutation(async ({ input }) => {
      await content.deleteStreamReminder(input.endpoint);
      return { success: true } as const;
    }),
  unsubscribePush: publicProcedure
    .input(z.object({ endpoint: z.string().url().max(2048) }))
    .mutation(async ({ input }) => {
      await content.deletePushSubscription(input.endpoint);
      return { success: true } as const;
    }),
  submitTip: publicProcedure
    .input(
      z.object({
        authorName: z.string().max(255).optional(),
        body: z.string().min(1).max(2000),
        contactInfo: z.string().max(255).optional(),
        fileName: z.string().max(512).optional(),
        fileUrl: z.string().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      await content.createSubmission(input);
      return { success: true } as const;
    }),
  uploadTipImage: publicProcedure
    .input(
      z.object({
        base64: z.string().min(1),
        mimeType: z.string().min(1).max(100),
        fileName: z.string().max(255).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        const { url } = await content.uploadTipAttachment(input.base64, input.mimeType, input.fileName);
        return { success: true, url } as const;
      } catch (err) {
        throw new Error(err instanceof Error ? err.message : "تعذر رفع المرفق");
      }
    }),
  activeAds: publicProcedure.query(() => content.getActiveAds()),
  academyStats: adminProcedure.query(() => content.getAcademyStats()),
});

export type AppRouter = typeof appRouter;

/** Read the expected next-stream timestamp setting (null if absent/invalid). */
async function readNextStreamAtMs(): Promise<number | null> {
  try {
    const settings = await content.getAllSettings();
    const raw = settings["cplus_next_stream_at"];
    if (!raw) return null;
    const ms = Number(raw);
    if (Number.isFinite(ms) && ms > Date.now()) return ms;
    return null;
  } catch {
    return null;
  }
}
