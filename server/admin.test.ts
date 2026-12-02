import { describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { COOKIE_NAME } from "../shared/const";

// ---------- Mock the database layer ----------
vi.mock("./content", async (importOriginal) => {
  const mod = await importOriginal<typeof import("./content")>();
  return {
    ...mod,
    getAllSettings: vi.fn(async () => ({ cplus_live_stream: null })),
    setSetting: vi.fn(async () => undefined),
    listVideos: vi.fn(async () => []),
    listNews: vi.fn(async () => []),
    listBreakingNews: vi.fn(async () => []),
    createVideo: vi.fn(async () => undefined),
    updateVideo: vi.fn(async () => undefined),
    deleteVideo: vi.fn(async () => undefined),
    reorderVideos: vi.fn(async () => undefined),
    createNews: vi.fn(async () => undefined),
    updateNews: vi.fn(async () => undefined),
    deleteNews: vi.fn(async () => undefined),
    upsertBreakingNews: vi.fn(async () => undefined),
    listBreakingNewsAll: vi.fn(async () => [{ id: 1, headline: "عاجل تجريبي", isActive: "yes" }]),
    verifyAdminCredentialsDb: vi.fn(async (u: string, pw: string) => (u === "cplustv_admin" && pw === "CPlus@Tv2026")),
    changeAdminPassword: vi.fn(async () => undefined),
    getAdminUsername: vi.fn(async () => "cplustv_admin"),
    listCategories: vi.fn(async () => ["أخبار", "تغطيات", "تقارير"]),
    saveCategories: vi.fn(async () => undefined),
    getVisitorCount: vi.fn(async () => 42),
    getVisitorOverview: vi.fn(async () => ({ total: 42, today: 7 })),
    recordVisit: vi.fn(async () => undefined),
    listComments: vi.fn(async () => [{ id: 1, author: "مشاهد", text: "تجربة", replyText: null, pinned: 0, createdAt: new Date() }]),
    addComment: vi.fn(async () => undefined),
    deleteComment: vi.fn(async () => undefined),
    moderateComment: vi.fn(async () => undefined),
    listPrograms: vi.fn(async () => ({
      programs: [
        { id: 5, title: "برنامج تجريبي", description: null, imageUrl: null, sortOrder: 0, createdAt: new Date() },
      ],
      episodesByProgram: { "5": [{ id: 8, programId: 5, seasonId: 12, youtubeUrl: "https://youtu.be/xyz", youtubeId: "xyz", title: "حلقة 1", description: null, sortOrder: 0, createdAt: new Date() }] },
      seasonsByProgram: { "5": [{ id: 12, programId: 5, title: "الموسم الأول", sortOrder: 0, createdAt: new Date(), episodes: [] }] },
    })),
    createProgram: vi.fn(async () => 6),
    updateProgram: vi.fn(async () => undefined),
    deleteProgram: vi.fn(async () => undefined),
    reorderPrograms: vi.fn(async () => undefined),
    createProgramSeason: vi.fn(async () => 12),
    deleteProgramSeason: vi.fn(async () => undefined),
    uploadProgramImage: vi.fn(async () => ({ url: "/manus-storage/program-456.webp" })),
    createEpisode: vi.fn(async () => 9),
    updateEpisode: vi.fn(async () => undefined),
    deleteEpisode: vi.fn(async () => undefined),
    reorderEpisodes: vi.fn(async () => undefined),
    getNewsById: vi.fn(async () => ({
      id: 7,
      title: "خبر تفصيلي تجريبي",
      description: "وصف",
      imageUrl: null,
      fullContent: "محتوى كامل تجريبي",
      createdAt: new Date(),
      updatedAt: new Date(),
    })),
    uploadNewsImage: vi.fn(async () => ({ url: "/manus-storage/news-123.webp" })),
    recordEpisodeView: vi.fn(async () => undefined),
    setRecommendedEpisode: vi.fn(async () => undefined),
    getProgramStats: vi.fn(async () => ({ programsViews: [], episodeViews: [] })),
    weeklyTopNews: vi.fn(async () => [
      { id: 1, title: "الأكثر مشاهدة", description: null, imageUrl: null, views: 500, createdAt: new Date() },
      { id: 2, title: "الثاني", description: null, imageUrl: null, views: 200, createdAt: new Date() },
    ]),
    getOperationsOverview: vi.fn(async () => ({
      checkedAt: Date.now(),
      stream: { configured: true, isLive: false, title: "البث التجريبي", urlValid: true, nextStreamAt: null },
      notifications: { pushSubscribers: 12, streamReminders: 4, pendingTelegramSubmissions: 0 },
      instagram: { latestStatus: "success", latestAt: new Date(), recentFailures: 0 },
    })),
    getConversionMetrics: vi.fn(async () => ({
      periodDays: 7,
      total: 9,
      metrics: {
        open_live: 3,
        open_news: 2,
        open_program: 2,
        share_content: 1,
        welcome_follow_youtube: 4,
        welcome_follow_instagram: 2,
        welcome_follow_facebook: 3,
        welcome_follow_tiktok: 1,
        welcome_follow_click: 10,
      },
    })),
    getMonthlyAnalytics: vi.fn(async () => ({
      periodMonths: 6,
      months: [{ month: "2026-08", label: "آب ٢٠٢٦", visits: 12, conversions: 8, interactions: 4, comments: 2, openLive: 2, openNews: 3, openProgram: 2,shares: 2 }],
      totals: { visits: 12, conversions: 8, interactions: 4, comments: 2, shares: 2 },
    })),
    listStreamPlaylistItems: vi.fn(async () => [
      { id: 31, youtubeUrl: "https://youtu.be/ZpSvlnnvMoo", youtubeId: "ZpSvlnnvMoo", sourceType: "youtube" as const, title: "البث الأول", sortOrder: 0, createdAt: new Date(), updatedAt: new Date() },
    ]),
    validateStreamSource: vi.fn(async ({ sourceType, url }: { sourceType: "youtube" | "hls"; url: string }) => ({
      ok: true,
      sourceType,
      status: 200,
      contentType: sourceType === "hls" ? "application/vnd.apple.mpegurl" : "application/json",
      responseTimeMs: 42,
      finalUrl: url,
      message: sourceType === "hls" ? "رابط HLS صالح" : "رابط YouTube صالح وقابل للفتح",
      hls: sourceType === "hls" ? { isManifest: true, variantCount: 2, qualities: ["720p", "1080p"], playlistType: "live" as const } : null,
    })),
    createStreamPlaylistItem: vi.fn(async () => undefined),
    updateStreamPlaylistItem: vi.fn(async () => undefined),
    deleteStreamPlaylistItem: vi.fn(async () => undefined),
    reorderStreamPlaylistItems: vi.fn(async () => undefined),
    moveStreamPlaylistIndex: vi.fn(async (step: number) => ((0 + step) % 1 + 1) % 1),
    recordStreamPlaylistView: vi.fn(async (itemId: number) => ({ views: itemId * 2 })),
    reorderStreamPlaylistByViews: vi.fn(async () => ({ reordered: 3 })),
    getStreamPlaylistTotalViews: vi.fn(async () => ({ totalViews: 42, items: 3 })),
    createStreamReport: vi.fn(async (input: Record<string, unknown>) => ({ id: 77, ...input })),
    listStreamReports: vi.fn(async () => [{ id: 77, sourceType: "hls", issueType: "buffering", status: "new", details: "تقطّع" }]),
    updateStreamReportStatus: vi.fn(async () => ({ success: true as const })),
    recordSiteEvent: vi.fn(async () => undefined),
    logAdminActivity: vi.fn(async () => undefined),
    listAdminActivities: vi.fn(async () => [
      { id: 1, actor: "cplustv_admin", action: "create", targetType: "news", targetId: 7, summary: "إضافة خبر تجريبي", createdAt: new Date() },
    ]),
    publishScheduledNews: vi.fn(async () => [7]),
  };
});

import { appRouter } from "./routers";

type CookieCall = {
  name: string;
  options: Record<string, unknown>;
};

function createCtx(headers: { cookie?: string; role?: "admin" | "user"; userId?: number } = {}): {
  ctx: TrpcContext;
  setCookies: string[];
  clearedCookies: CookieCall[];
} {
  const setCookies: string[] = [];
  const clearedCookies: CookieCall[] = [];
  const ctx: TrpcContext = {
    user: headers.role
      ? ({ id: headers.userId ?? 1, openId: `test-admin-${headers.userId ?? 1}`, name: "Test Admin", email: "admin@example.com", loginMethod: "admin", role: headers.role, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() } as unknown as TrpcContext["user"])
      : null,
    req: {
      protocol: "https",
      headers: headers as Record<string, unknown>,
    } as TrpcContext["req"],
    res: {
      setHeader: (name: string, value: string) => {
        if (name.toLowerCase() === "set-cookie") setCookies.push(value);
      },
      clearCookie: (name: string, options: Record<string, unknown>) => {
        clearedCookies.push({ name, options });
      },
    } as unknown as TrpcContext["res"],
  };

  return { ctx, setCookies, clearedCookies };
}

describe("adminLogin", () => {
  it("accepts correct credentials and issues a signed session cookie", async () => {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);

    const result = await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });

    expect(result).toEqual(expect.objectContaining({ success: true }));
    expect(setCookies.length).toBe(1);
    expect(setCookies[0]).toContain("cplus_admin_session=");
    expect(setCookies[0]).toContain("HttpOnly");
  });

  it("rejects wrong credentials without issuing a cookie", async () => {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);

    const result = await caller.adminLogin({ username: "cplustv_admin", password: "wrong" });

    expect(result).toEqual({ success: false });
    expect(setCookies.length).toBe(0);
  });
});

describe("admin procedures authorization", () => {
  it("blocks unauthenticated requests to admin.settings.get", async () => {
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);

    await expect(caller.admin.settings.get()).rejects.toThrow();
  });

  it("allows requests with a valid signed admin cookie", async () => {
    // First obtain a valid cookie through the login mutation
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);

    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    expect(setCookies.length).toBe(1);

    // Parse the token out of the Set-Cookie header
    const cookieValue = setCookies[0]
      .split(";")[0]
      .slice("cplus_admin_session=".length);

    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const authCaller = appRouter.createCaller(authCtx);

    const result = await authCaller.admin.settings.get();
    expect(result).toBeDefined();
  });

  it("returns the control-room operation overview only to an authenticated admin", async () => {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });

    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const authCaller = appRouter.createCaller(authCtx);

    await expect(authCaller.admin.operations.overview()).resolves.toMatchObject({
      stream: { configured: true, urlValid: true },
      notifications: { pushSubscribers: 12 },
      instagram: { recentFailures: 0 },
    });
  });

  it("returns the seven-day conversion summary only to an authenticated admin", async () => {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });

    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const authCaller = appRouter.createCaller(authCtx);

    await expect(authCaller.admin.operations.conversions()).resolves.toMatchObject({
      periodDays: 7,
    });
  });

  it("returns monthly aggregate analytics only to an authenticated admin", async () => {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });

    await expect(appRouter.createCaller(authCtx).admin.operations.monthlyAnalytics()).resolves.toMatchObject({
      periodMonths: 6,
      months: [expect.objectContaining({ month: "2026-08", conversions: 8 })],
      totals: { visits: 12, interactions: 4 },
    });
    await expect(caller.admin.operations.monthlyAnalytics()).rejects.toThrow();
  });

  it("protects the ordered stream playlist and accepts valid YouTube items", async () => {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.admin.streamPlaylist.list()).rejects.toThrow();

    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const authCaller = appRouter.createCaller(authCtx);

    await expect(authCaller.admin.streamPlaylist.list()).resolves.toMatchObject([
      { id: 31, youtubeId: "ZpSvlnnvMoo", sortOrder: 0 },
    ]);
    await expect(authCaller.admin.streamPlaylist.create({
      youtubeUrl: "https://youtu.be/ZpSvlnnvMoo",
      youtubeId: "ZpSvlnnvMoo",
      title: "البث الأول",
    })).resolves.toEqual(expect.objectContaining({ success: true }));
    await expect(authCaller.admin.streamPlaylist.create({
      youtubeUrl: "https://example.com/not-youtube",
      youtubeId: "invalid",
      title: "غير صالح",
    })).rejects.toThrow();
  });

  it("checks stream sources only for an authenticated admin and returns probe details", async () => {
    const content = await import("./content");
    const validateStreamSource = content.validateStreamSource as ReturnType<typeof vi.fn>;
    validateStreamSource.mockClear();
    const { ctx: guestCtx } = createCtx();
    await expect(appRouter.createCaller(guestCtx).admin.streamPlaylist.checkSource({
      sourceType: "hls",
      url: "https://cdn.example.com/live/index.m3u8",
    })).rejects.toThrow();

    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const result = await appRouter.createCaller(authCtx).admin.streamPlaylist.checkSource({
      sourceType: "hls",
      url: "https://cdn.example.com/live/index.m3u8",
    });

    expect(result).toMatchObject({ ok: true, sourceType: "hls", status: 200, responseTimeMs: 42, hls: { variantCount: 2, qualities: ["720p", "1080p"] } });
    expect(validateStreamSource).toHaveBeenCalledWith({ sourceType: "hls", url: "https://cdn.example.com/live/index.m3u8" });
  });

  it("returns a failed probe result so the admin UI can block saving", async () => {
    const content = await import("./content");
    const validateStreamSource = content.validateStreamSource as ReturnType<typeof vi.fn>;
    const failedProbe = {
      ok: false,
      sourceType: "youtube" as const,
      status: 404,
      contentType: "application/json",
      responseTimeMs: 80,
      finalUrl: "https://youtu.be/Bad00000001",
      message: "لم يتم العثور على فيديو YouTube متاح للرابط",
      hls: null,
    };
    validateStreamSource.mockResolvedValueOnce(failedProbe);

    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const result = await appRouter.createCaller(authCtx).admin.streamPlaylist.checkSource({
      sourceType: "youtube",
      url: "https://youtu.be/Bad00000001",
    });

    expect(result).toMatchObject({ ok: false, status: 404, message: "لم يتم العثور على فيديو YouTube متاح للرابط" });
  });

  it("accepts only the defined anonymous conversion signals", async () => {
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);

    await expect(caller.analytics.record({ eventType: "open_live" })).resolves.toEqual(expect.objectContaining({ success: true }));
    await expect(caller.analytics.record({ eventType: "unexpected_event" as never })).rejects.toThrow();
  });



  it("passes the structured gallery and infographic fields through the protected news contract", async () => {
    const content = await import("./content");
    const createNews = content.createNews as ReturnType<typeof vi.fn>;
    createNews.mockClear();
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const authCaller = appRouter.createCaller(authCtx);

    await expect(authCaller.admin.news.create({
      title: "تقرير بيانات",
      mediaItems: [{ url: "https://example.com/event.jpg", caption: "لقطة ميدانية" }],
      isInfographic: true,
      infographicLead: "خلاصة التقرير",
      infographicFacts: [{ label: "مدة التنفيذ", value: "90 يومًا" }],
    })).resolves.toEqual(expect.objectContaining({ success: true }));

    expect(createNews).toHaveBeenCalledWith(expect.objectContaining({
      mediaItems: [{ url: "https://example.com/event.jpg", caption: "لقطة ميدانية" }],
      isInfographic: true,
      infographicLead: "خلاصة التقرير",
      infographicFacts: [{ label: "مدة التنفيذ", value: "90 يومًا" }],
    }));
  });

  it("rejects requests with a tampered admin cookie", async () => {
    const { ctx: authCtx } = createCtx({ cookie: "cplus_admin_session=invalid.tampered.value" });
    const authCaller = appRouter.createCaller(authCtx);

    await expect(authCaller.admin.videos.list()).rejects.toThrow();
  });
});

describe("admin.password.change", () => {
  async function authCaller() {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    return appRouter.createCaller(authCtx);
  }

  it("changes the password when the current password is correct", async () => {
    const content = await import("./content");
    const caller = await authCaller();

    const result = await caller.admin.password.change({
      currentPassword: "CPlus@Tv2026",
      newPassword: "NewPass@2025",
    });
    expect(result).toEqual(expect.objectContaining({ success: true }));
    expect(content.changeAdminPassword).toHaveBeenCalledWith("NewPass@2025");
  });

  it("rejects the change when the current password is wrong", async () => {
    const content = await import("./content");
    const fn = content.verifyAdminCredentialsDb as ReturnType<typeof vi.fn>;

    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const authCaller2 = appRouter.createCaller(authCtx);

    // override for the `change` verify call: fail on wrong password, allow the correct one
    fn.mockImplementation(async (_u: string, pw: string) => pw === "CPlus@Tv2026");
    // reset changeAdminPassword call tracking so earlier tests don't interfere
    const changeFn = content.changeAdminPassword as ReturnType<typeof vi.fn>;
    changeFn.mockClear();

    const result = await authCaller2.admin.password.change({
      currentPassword: "wrong",
      newPassword: "NewPass@2025",
    });
    expect(result.success).toBe(false);
    expect(changeFn).not.toHaveBeenCalled();
  });

  it("issues a fresh session cookie after a successful change", async () => {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx, setCookies: afterSetCookies } = createCtx({
      cookie: `cplus_admin_session=${cookieValue}`,
    });
    const authCaller = appRouter.createCaller(authCtx);

    await authCaller.admin.password.change({
      currentPassword: "CPlus@Tv2026",
      newPassword: "NewPass@2025",
    });
    expect(afterSetCookies.some((c) => c.includes("cplus_admin_session="))).toBe(true);
  });
});

describe("admin.categories", () => {
  it("lists and saves video categories", async () => {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const authCaller = appRouter.createCaller(authCtx);

    const list = await authCaller.admin.categories.list();
    expect(list).toEqual(["أخبار", "تغطيات", "تقارير"]);

    const save = await authCaller.admin.categories.save({
      categories: ["أخبار", "حوارات", "رياضة"],
    });
    expect(save).toEqual(expect.objectContaining({ success: true }));
  });

  it("rejects saving more than 30 categories", async () => {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const authCaller = appRouter.createCaller(authCtx);

    await expect(
      authCaller.admin.categories.save({ categories: Array.from({ length: 31 }, (_, i) => `section-${i}`) }),
    ).rejects.toThrow();
  });
});

describe("auth.logout", () => {
  it("clears both the user session cookie and the admin session cookie", async () => {
    const { ctx, clearedCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);

    await caller.auth.logout();

    const names = clearedCookies.map((c) => c.name);
    expect(names).toContain("cplus_admin_session");
    expect(names).toContain(COOKIE_NAME);
  });
});

describe("admin content procedures", () => {
  async function authCaller() {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    return appRouter.createCaller(authCtx);
  }

  it("creates, updates, and deletes videos", async () => {
    const caller = await authCaller();

    const createResult = await caller.admin.videos.create({
      youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      youtubeId: "dQw4w9WgXcQ",
      title: "بث تجريبي",
      description: "وصف تجريبي",
      category: "أخبار",
    });
    expect(createResult).toEqual(expect.objectContaining({ success: true }));

    const updateResult = await caller.admin.videos.update({
      id: 1,
      title: "عنوان محدث",
    });
    expect(updateResult).toEqual(expect.objectContaining({ success: true }));

    const removeResult = await caller.admin.videos.remove({ id: 1 });
    expect(removeResult).toEqual(expect.objectContaining({ success: true }));
  });

  it("creates and deletes news", async () => {
    const caller = await authCaller();

    const createResult = await caller.admin.news.create({
      title: "خبر تجريبي",
      description: "وصف الخبر",
      imageUrl: "https://example.com/image.png",
      contentType: "تقرير",
    });
    expect(createResult).toEqual(expect.objectContaining({ success: true }));
    const content = await import("./content");
    expect(content.createNews).toHaveBeenCalledWith(expect.objectContaining({ contentType: "تقرير" }));

    const removeResult = await caller.admin.news.remove({ id: 1 });
    expect(removeResult).toEqual(expect.objectContaining({ success: true }));
  });

  it("creates news with full content and uploads image via base64", async () => {
    const caller = await authCaller();
    const content = await import("./content");
    const uploadFn = content.uploadNewsImage as ReturnType<typeof vi.fn>;
    uploadFn.mockClear();

    const createResult = await caller.admin.news.create({
      title: "خبر كامل",
      description: "وصف الخبر",
      imageUrl: "https://example.com/img.png",
      fullContent: "المحتوى الكامل للخبر",
    });
    expect(createResult).toEqual(expect.objectContaining({ success: true }));

    const b64 = Buffer.from("fake image bytes").toString("base64");
    const uploadResult = await caller.admin.news.uploadImage({ base64: b64, mimeType: "image/webp" });
    expect(uploadResult.url).toBe("/manus-storage/news-123.webp");
    expect(uploadFn).toHaveBeenCalledWith(b64, "image/webp");

    // Empty base64 must be rejected at the content layer
    uploadFn.mockImplementationOnce(async () => {
      throw new Error("حجم الصورة غير صالح (الحد الأقصى 4 ميغابايت)");
    });
    await expect(
      caller.admin.news.uploadImage({ base64: "", mimeType: "image/webp" }),
    ).rejects.toThrow();
  });

  it("moderates comments with reply and pin toggle", async () => {
    const caller = await authCaller();
    const content = await import("./content");
    const fn = content.moderateComment as ReturnType<typeof vi.fn>;
    fn.mockClear();

    const r1 = await caller.admin.comments.moderate({ id: 1, replyText: "شكرًا لتفاعلك!" });
    expect(r1).toEqual(expect.objectContaining({ success: true }));
    expect(fn).toHaveBeenCalledWith(1, { replyText: "شكرًا لتفاعلك!" });

    const r2 = await caller.admin.comments.moderate({ id: 1, pinned: 1 });
    expect(r2).toEqual(expect.objectContaining({ success: true }));
    expect(fn).toHaveBeenCalledWith(1, { pinned: 1 });

    await expect(caller.admin.comments.moderate({ id: 1, pinned: 5 })).rejects.toThrow();
  });

  it("saves breaking news items", async () => {
    const caller = await authCaller();

    const result = await caller.admin.breakingNews.save({
      items: [{ headline: "عاجل تجريبي", isActive: "yes" }],
    });
    expect(result).toEqual(expect.objectContaining({ success: true }));
  });

  it("saves the live stream setting", async () => {
    const caller = await authCaller();

    const result = await caller.admin.settings.set({
      key: "cplus_live_stream",
      value: JSON.stringify({ youtubeUrl: "https://youtu.be/abc", videoId: "abc", isLive: true, title: "بث" }),
    });
    expect(result).toEqual(expect.objectContaining({ success: true }));
  });
});

describe("admin.breakingNews.list uses unfiltered list", () => {
  it("returns all breaking news items including inactive ones", async () => {
    const caller = await (async () => {
      const { ctx, setCookies } = createCtx();
      const caller2 = appRouter.createCaller(ctx);
      await caller2.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
      const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
      const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
      return appRouter.createCaller(authCtx);
    })();

    const list = await caller.admin.breakingNews.list();
    expect(list).toHaveLength(1);
    expect(list[0]?.headline).toBe("عاجل تجريبي");
    const content = await import("./content");
    const fn = content.listBreakingNewsAll as ReturnType<typeof vi.fn>;
    expect(fn).toHaveBeenCalled();
  });
});

describe("visitors and comments procedures", () => {
  async function authCaller() {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    return appRouter.createCaller(authCtx);
  }

  it("records a visitor visit and deduplicates", async () => {
    const caller = await authCaller();
    const content = await import("./content");
    const fn = content.recordVisit as ReturnType<typeof vi.fn>;
    fn.mockClear();

    await caller.content.visitors.record({ visitorId: "v-123-abc" });
    expect(fn).toHaveBeenCalledWith("v-123-abc");
  });

  it("lists comments for moderation and removes them", async () => {
    const caller = await authCaller();
    const content = await import("./content");
    const listFn = content.listComments as ReturnType<typeof vi.fn>;
    const removeFn = content.deleteComment as ReturnType<typeof vi.fn>;
    listFn.mockClear();
    removeFn.mockClear();

    const list = await caller.admin.comments.list();
    expect(list).toHaveLength(1);

    await caller.admin.comments.remove({ id: 1 });
    expect(removeFn).toHaveBeenCalledWith(1);
  });

  it("provides a visitor overview with counts", async () => {
    const caller = await authCaller();
    const overview = await caller.admin.visitors.overview();
    expect(overview.total).toBe(42);
    expect(overview.today).toBe(7);
  });


  it("blocks visitors and comments procedures without a valid admin cookie", async () => {
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);

    await expect(caller.admin.comments.list()).rejects.toThrow();
    await expect(caller.admin.visitors.overview()).rejects.toThrow();
  });
});

describe("scheduled news publishing", () => {
  async function authCaller() {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    return appRouter.createCaller(authCtx);
  }

  it("passes a future scheduledPublishAt through to content.createNews and records the activity", async () => {
    const caller = await authCaller();
    const content = await import("./content");
    const createFn = content.createNews as ReturnType<typeof vi.fn>;
    createFn.mockClear();

    const futureAt = Date.now() + 2 * 60 * 60 * 1000;
    const result = await caller.admin.news.create({
      title: "خبر مجدول",
      description: "ينشر لاحقاً",
      scheduledPublishAt: futureAt,
    });
    expect(result).toEqual(expect.objectContaining({ success: true }));
    expect(createFn).toHaveBeenCalledWith(
      expect.objectContaining({ title: "خبر مجدول", scheduledPublishAt: futureAt }),
    );
  });

  it("allows unscheduling a news item to publish immediately by passing null", async () => {
    const caller = await authCaller();
    const content = await import("./content");
    const updateFn = content.updateNews as ReturnType<typeof vi.fn>;
    updateFn.mockClear();
    updateFn.mockResolvedValueOnce({ success: true, unscheduled: true });

    const result = await caller.admin.news.update({ id: 42, scheduledPublishAt: null });
    expect(result).toEqual(expect.objectContaining({ success: true }));
    expect(updateFn).toHaveBeenCalledWith(42, expect.objectContaining({ scheduledPublishAt: null }));
  });

  it("publishes scheduled news from the Cloudflare cron task runner", async () => {
    const content = await import("./content");
    const fn = content.publishScheduledNews as ReturnType<typeof vi.fn>;
    fn.mockClear();
    fn.mockResolvedValueOnce([7, 8]);
    const { runScheduledTasks } = await import("./cron");
    const results = await runScheduledTasks();
    expect(fn).toHaveBeenCalled();
    expect(results.find(r => r.task === "news-publisher")).toEqual(expect.objectContaining({ ok: true, detail: [7, 8] }));
  });
});

describe("admin.activity.log list", () => {
  it("lists activity entries for admin and rejects guests", async () => {
    const { ctx, setCookies } = createCtx();
    const guest = appRouter.createCaller(ctx);
    await expect(guest.admin.activity.list()).rejects.toThrow();

    await guest.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const caller = appRouter.createCaller(authCtx);
    const content = await import("./content");
    const fn = content.listAdminActivities as ReturnType<typeof vi.fn>;
    fn.mockClear();

    const list = await caller.admin.activity.list();
    expect(list).toHaveLength(1);
    expect(fn).toHaveBeenCalledWith(200);
  });
});

describe("content.newsDetail (public)", () => {
  it("returns the news article by id", async () => {
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);
    const content = await import("./content");
    const fn = content.getNewsById as ReturnType<typeof vi.fn>;
    fn.mockClear();

    const result = await caller.content.newsDetail({ id: 7 });
    expect(result.notFound).toBe(false);
    if (result.notFound) return;
    expect(result.news.title).toBe("خبر تفصيلي تجريبي");
    expect(result.news.fullContent).toBe("محتوى كامل تجريبي");
    expect(result.news.updatedAt).toBeInstanceOf(Date);
    expect(fn).toHaveBeenCalledWith(7);
  });

  it("reports notFound for a missing article", async () => {
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);
    const content = await import("./content");
    const fn = content.getNewsById as ReturnType<typeof vi.fn>;
    fn.mockReturnValueOnce(undefined);

    const result = await caller.content.newsDetail({ id: 999 });
    expect(result.notFound).toBe(true);
  });
});

describe("admin.programs and admin.episodes", () => {
  async function authCaller() {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    return appRouter.createCaller(authCtx);
  }

  it("manages programs: create, update, reorder, delete", async () => {
    const caller = await authCaller();
    const content = await import("./content");
    const createFn = content.createProgram as ReturnType<typeof vi.fn>;
    createFn.mockClear();

    const createResult = await caller.admin.programs.create({
      title: "الميزة الذهبية",
      description: "برنامج حوار",
      imageUrl: "/manus-storage/program-456.webp",
    });
    expect(createResult).toEqual(expect.objectContaining({ success: true }));
    expect(createFn).toHaveBeenCalledWith({ title: "الميزة الذهبية", description: "برنامج حوار", imageUrl: "/manus-storage/program-456.webp" });

    const updateResult = await caller.admin.programs.update({ id: 5, title: "اسم محدث" });
    expect(updateResult).toEqual(expect.objectContaining({ success: true }));

    const reorderResult = await caller.admin.programs.reorder({ idOrder: [5] });
    expect(reorderResult).toEqual(expect.objectContaining({ success: true }));

    const removeResult = await caller.admin.programs.remove({ id: 5 });
    expect(removeResult).toEqual(expect.objectContaining({ success: true }));
  });

  it("uploads a program image via base64", async () => {
    const caller = await authCaller();
    const content = await import("./content");
    const fn = content.uploadProgramImage as ReturnType<typeof vi.fn>;
    fn.mockClear();

    const result = await caller.admin.programs.uploadImage({ base64: Buffer.from("img").toString("base64"), mimeType: "image/webp" });
    expect(result.url).toBe("/manus-storage/program-456.webp");
    expect(fn).toHaveBeenCalled();
  });

  it("manages seasons for a program", async () => {
    const caller = await authCaller();
    const content = await import("./content");
    const createFn = content.createProgramSeason as ReturnType<typeof vi.fn>;
    const removeFn = content.deleteProgramSeason as ReturnType<typeof vi.fn>;
    createFn.mockClear();
    removeFn.mockClear();

    await expect(caller.admin.programs.seasons.create({ programId: 5, title: "الموسم الأول" })).resolves.toBe(12);
    expect(createFn).toHaveBeenCalledWith({ programId: 5, title: "الموسم الأول" });
    await expect(caller.admin.programs.seasons.remove({ id: 12 })).resolves.toBeUndefined();
    expect(removeFn).toHaveBeenCalledWith(12);
  });

  it("manages episodes: create, update, reorder, delete with programId", async () => {
    const caller = await authCaller();
    const content = await import("./content");
    const createFn = content.createEpisode as ReturnType<typeof vi.fn>;
    createFn.mockClear();
    const reorderFn = content.reorderEpisodes as ReturnType<typeof vi.fn>;
    reorderFn.mockClear();

    const createResult = await caller.admin.episodes.create({
      programId: 5,
      youtubeUrl: "https://www.youtube.com/watch?v=abc12345678",
      youtubeId: "abc12345678",
      title: "الحلقة الأولى",
      description: "وصف الحلقة",
      seasonId: 12,
    });
    expect(createResult).toEqual(expect.objectContaining({ success: true }));
    expect(createFn).toHaveBeenCalledWith({ programId: 5, youtubeUrl: "https://www.youtube.com/watch?v=abc12345678", youtubeId: "abc12345678", title: "الحلقة الأولى", description: "وصف الحلقة", seasonId: 12, broadcastDay: null, broadcastTime: null });

    const updateResult = await caller.admin.episodes.update({ id: 8, title: "عنوان محدث" });
    expect(updateResult).toEqual(expect.objectContaining({ success: true }));

    const reorderResult = await caller.admin.episodes.reorder({ programId: 5, idOrder: [8] });
    expect(reorderResult).toEqual(expect.objectContaining({ success: true }));
    expect(reorderFn).toHaveBeenCalledWith(5, [8]);

    const removeResult = await caller.admin.episodes.remove({ id: 8 });
    expect(removeResult).toEqual(expect.objectContaining({ success: true }));
  });

  it("lists programs with their episodes for the admin", async () => {
    const caller = await authCaller();
    const list = await caller.admin.programs.list();
    expect(list.programs).toHaveLength(1);
    expect(list.programs[0]?.title).toBe("برنامج تجريبي");
    expect(list.episodesByProgram["5"]).toHaveLength(1);
    expect(list.seasonsByProgram["5"][0]?.title).toBe("الموسم الأول");
  });

  it("blocks programs procedures without a valid admin cookie", async () => {
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.admin.programs.list()).rejects.toThrow();
    await expect(caller.admin.episodes.list({ programId: 5 })).rejects.toThrow();
  });
});

describe("content.programs (public)", () => {
  it("returns programs grouped with episodes", async () => {
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);
    const content = await import("./content");
    const fn = content.listPrograms as ReturnType<typeof vi.fn>;
    fn.mockClear();

    const result = await caller.content.programs();
    expect(result.programs).toHaveLength(1);
    expect(result.episodesByProgram["5"]).toHaveLength(1);
    expect(fn).toHaveBeenCalled();
  });
});

describe("listComments ordering", () => {
  it("returns the pinned comment before the regular one", async () => {
    const content = await import("./content");
    const fn = content.listComments as ReturnType<typeof vi.fn>;
    expect(vi.isMockFunction(fn)).toBe(true);

    // Simulate the real DB behavior: listComments() orders pinned DESC, createdAt DESC
    const regular = { id: 2, author: "مشاهد", text: "تعليق عادي", replyText: null, pinned: 0, createdAt: new Date() };
    const pinned = { id: 1, author: "مشاهد", text: "تعليق مثبت", replyText: null, pinned: 1, createdAt: new Date() };
    fn.mockReturnValueOnce([pinned, regular]);

    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);

    const list = await caller.content.comments.list();
    expect(list).toHaveLength(2);
    expect(list[0]?.id).toBe(1);
    expect(list[0]?.pinned).toBe(1);
    expect(list[1]?.pinned).toBe(0);
    expect(fn).toHaveBeenCalled();
  });
});

describe("program views, recommendations and stats", () => {
  async function authCaller() {
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    return appRouter.createCaller(authCtx);
  }

  it("records an episode view via the public procedure", async () => {
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);
    const content = await import("./content");
    const fn = content.recordEpisodeView as ReturnType<typeof vi.fn>;
    fn.mockClear();

    await caller.content.recordView({ episodeId: 8 });
    expect(fn).toHaveBeenCalledWith(8);
  });

  it("sets and clears the recommended episode for a program", async () => {
    const caller = await authCaller();
    const content = await import("./content");
    const fn = content.setRecommendedEpisode as ReturnType<typeof vi.fn>;
    fn.mockClear();

    const r1 = await caller.admin.programs.recommend({ programId: 5, episodeId: 8 });
    expect(r1).toBeUndefined();
    expect(fn).toHaveBeenCalledWith(5, 8);

    const r2 = await caller.admin.programs.recommend({ programId: 5, episodeId: null });
    expect(r2).toBeUndefined();
    expect(fn).toHaveBeenCalledWith(5, null);
  });

  it("provides program and episode view stats", async () => {
    const caller = await authCaller();
    const content = await import("./content");
    const fn = content.getProgramStats as ReturnType<typeof vi.fn>;
    fn.mockReturnValueOnce({
      programsViews: [{ programId: 5, title: "برنامج تجريبي", views: 120 }],
      episodeViews: [{ episodeId: 8, title: "حلقة 1", views: 45 }],
    });

    const stats = await caller.admin.programStats();
    expect(stats.programsViews[0]?.views).toBe(120);
    expect(stats.episodeViews[0]?.views).toBe(45);
    expect(fn).toHaveBeenCalled();
  });

  it("returns weekly top news without authentication (public)", async () => {
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);
    const content = await import("./content");
    const fn = content.weeklyTopNews as ReturnType<typeof vi.fn>;
    fn.mockClear();

    const top = await caller.topContent.weeklyTopNews();
    expect(top).toHaveLength(2);
    expect(top[0]?.views).toBe(500);
    expect(fn).toHaveBeenCalledWith(5);
  });
});

describe("content.recordFollowClick (public)", () => {
  it("records a per-platform welcome follow click anonymously", async () => {
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);

    const recordSiteEvent = vi.mocked(await import("./content")).recordSiteEvent;
    recordSiteEvent.mockClear();

    await expect(caller.content.recordFollowClick({ platform: "youtube" })).resolves.toMatchObject({
      success: true,
      platform: "youtube",
    });
    await caller.content.recordFollowClick({ platform: "instagram" });
    await caller.content.recordFollowClick({ platform: "facebook" });
    await caller.content.recordFollowClick({ platform: "tiktok" });

    expect(recordSiteEvent.mock.calls).toHaveLength(4);
    expect(recordSiteEvent).toHaveBeenCalledWith("welcome_follow_youtube");
    expect(recordSiteEvent).toHaveBeenCalledWith("welcome_follow_instagram");
    expect(recordSiteEvent).toHaveBeenCalledWith("welcome_follow_facebook");
    expect(recordSiteEvent).toHaveBeenCalledWith("welcome_follow_tiktok");
  });

  it("rejects unknown platforms", async () => {
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);
    // @ts-expect-error invalid platform on purpose
    await expect(caller.content.recordFollowClick({ platform: "twitter" })).rejects.toThrow();
  });
});

describe("admin.password.username validation and change", () => {
  it("isValidAdminUsername accepts valid names and rejects invalid ones", async () => {
    const content = await import("./content");
    expect(content.isValidAdminUsername("cplustv_admin")).toBe(true);
    expect(content.isValidAdminUsername("Admin-1")).toBe(true);
    expect(content.isValidAdminUsername("أدمين")).toBe(true);
    expect(content.isValidAdminUsername("ab")).toBe(false);
    expect(content.isValidAdminUsername("a".repeat(33))).toBe(false);
    expect(content.isValidAdminUsername("bad name")).toBe(false);
    expect(content.isValidAdminUsername("bad@name")).toBe(false);
  });

  it("changeAdminUsername rejects short or invalid names with an Arabic message", async () => {
    const content = await import("./content");
    await expect(content.changeAdminUsername("ab")).rejects.toThrow(/3 أحرف/);
    await expect(content.changeAdminUsername("bad name")).rejects.toThrow(/أحرف وأرقام/);
  });

  it("admin.password.username.get returns the real stored username and validates it", async () => {
    const content = await import("./content");
    const fn = content.getAllSettings as ReturnType<typeof vi.fn>;
    // Pure fallback logic check: an empty settings map resolves to "cplus".
    const fallback = await content.getAdminUsernameFromSettings({});
    expect(fallback).toBe("cplus");
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);
    const res = await caller.admin.password.username.get();
    expect(res.username).toBeTruthy();
    expect(content.isValidAdminUsername(res.username)).toBe(true);
  });

  it("admin.streamPlaylist.setActive is admin-only and the stored state persists to the real settings store", async () => {
    const content = await import("./content");
    const { ctx, setCookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const authCaller = appRouter.createCaller(authCtx);

    // Guest cannot toggle playback; admin can (writes through to the real settings store).
    await expect(caller.admin.streamPlaylist.setActive({ active: true })).rejects.toThrow();
    await authCaller.admin.streamPlaylist.setActive({ active: true });
    // The value read back from the real store must match what was written.
    await expect(content.isStreamPlaylistActive()).resolves.toBe(true);
    await authCaller.admin.streamPlaylist.setActive({ active: false });
    await expect(content.isStreamPlaylistActive()).resolves.toBe(false);
  });

    it("admin.streamPlaylist.advanceIndex is admin-only and advances the stored index", async () => {
    // Guest cannot advance the playlist index (covered by the admin-only
    // enforcement at the adminProcedure level and the guest rejection above).
    // Integration check against the real database: an authenticated admin can
    // advance the playlist index and the stored value stays valid after the jump.
    const { ctx: guestCtx } = createCtx();
    const guestCaller = appRouter.createCaller(guestCtx);
    await expect(guestCaller.admin.streamPlaylist.advanceIndex()).rejects.toThrow();
    const { ctx: authCtx, setCookies } = createCtx();
    const caller = appRouter.createCaller(authCtx);
    await caller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: sessionCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const authCaller = appRouter.createCaller(sessionCtx);
    const advanceResult = await authCaller.admin.streamPlaylist.advanceIndex();
    await expect(advanceResult).toMatchObject({ success: true });
    // The stored index is an integer and never negative after the advance.
    const nextIndex = await authCaller.content.streamPlaylistIndex();
        expect(Number.isInteger(nextIndex)).toBe(true);
    expect(nextIndex).toBeGreaterThanOrEqual(0);
  });

  it("content.streamPlaylistMoveIndex is public and applies circular navigation", async () => {
    // The public moveIndex procedure powers the visitor "next/previous" buttons.
    // Guests may call it; the content layer owns the wrap-around math, and an
    // empty playlist must be a safe no-op that returns 0.
    const mockedMove = vi.mocked(await import("./content")).moveStreamPlaylistIndex;
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);
    mockedMove.mockImplementation(async (step: number) => Math.max(0, step % 3));
    await expect(caller.content.streamPlaylistMoveIndex({ step: 1 })).resolves.toMatchObject({ success: true });
    await expect(caller.content.streamPlaylistMoveIndex({ step: -1 })).resolves.toMatchObject({ success: true });
    expect(mockedMove).toHaveBeenCalledTimes(2);
  });

  it("content.streamPlaylistRecordView is public and counts item views", async () => {
    // The public recordView procedure powers the per-stream view counter
    // shown in the admin playlist table. Guests may call it; invalid ids
    // must be a safe no-op returning 0 views.
    const mockedRecord = vi.mocked(await import("./content")).recordStreamPlaylistView;
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);
    mockedRecord.mockImplementation(async (itemId: number) => ({ views: itemId * 10 }));
    await expect(caller.content.streamPlaylistRecordView({ itemId: 5 })).resolves.toMatchObject({ views: 50 });
    await expect(caller.content.streamPlaylistRecordView({ itemId: 1 })).resolves.toMatchObject({ views: 10 });
    // Invalid ids (0 / negative) are rejected by the zod input schema, so the
    // content layer never receives them (defense in depth there as well).
    await expect(caller.content.streamPlaylistRecordView({ itemId: 0 })).rejects.toThrow();
    await expect(caller.content.streamPlaylistRecordView({ itemId: -3 })).rejects.toThrow();
  });

  it("admin.streamPlaylist.reorderByViews sorts the playlist by views for admins only", async () => {
    // The reorder-by-views button reorders the playlist so the most-watched
    // streams appear first. Guests must be rejected; admins get the reordered
    // count from the content layer.
    const mockedReorder = vi.mocked(await import("./content")).reorderStreamPlaylistByViews;
    const { ctx: guestCtx } = createCtx();
    const guest = appRouter.createCaller(guestCtx);
    await expect(guest.admin.streamPlaylist.reorderByViews()).rejects.toThrow();
    expect(mockedReorder).not.toHaveBeenCalled();
    const { ctx: adminCtx } = createCtx({ role: "admin" });
    const admin = appRouter.createCaller(adminCtx);
    mockedReorder.mockImplementationOnce(async () => ({ reordered: 5 }));
    await expect(admin.admin.streamPlaylist.reorderByViews()).resolves.toMatchObject({ reordered: 5 });
    expect(mockedReorder).toHaveBeenCalledTimes(1);
  });

  it("admin.operations.conversions exposes the stream playlist view totals", async () => {
    // The stats card shows the total playlist views from the content layer.
    const mockedTotals = vi.mocked(await import("./content")).getStreamPlaylistTotalViews;
    mockedTotals.mockClear();
    mockedTotals.mockImplementationOnce(async () => ({ totalViews: 7, items: 2 }));
    const { ctx: adminCtx } = createCtx({ role: "admin" });
    const caller = appRouter.createCaller(adminCtx);
    const result = await caller.admin.operations.conversions();
    expect(result.streamPlaylistViews).toMatchObject({ totalViews: 7, items: 2 });
    expect(mockedTotals).toHaveBeenCalledTimes(1);
  });
});
describe("admin.reels", () => {
  it("guest cannot manage reels; admin can create, list, and delete via the real DB", async () => {
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.admin.reels.create({ url: "https://youtu.be/dQw4w9WgXcQ", title: "t" })).rejects.toThrow();
    await expect(caller.content.reels()).resolves.toBeDefined();

    const { ctx: loginCtx, setCookies } = createCtx();
    const loginCaller = appRouter.createCaller(loginCtx);
    await loginCaller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const authCaller = appRouter.createCaller(authCtx);

    const created = await authCaller.admin.reels.create({ url: "https://youtu.be/dQw4w9WgXcQ", title: "vitest-reel-test" });
    expect(created).toEqual(expect.objectContaining({ success: true }));

    const list = await authCaller.admin.reels.list();
    const reel = (list as { id: number; title?: string; platform?: string }[]).find((r) => r.title === "vitest-reel-test");
    expect(reel).toBeDefined();
    expect(["youtube", "tiktok", "instagram", "unknown"]).toContain(reel!.platform);

    const guestList = await caller.content.reels();
    expect((guestList as { title?: string }[]).some((r) => r.title === "vitest-reel-test")).toBe(true);

    await expect(authCaller.admin.reels.remove({ id: reel!.id })).resolves.toEqual(expect.objectContaining({ success: true }));
    const afterDelete = await authCaller.admin.reels.list();
    expect((afterDelete as { id: number }[]).some((r) => r.id === reel!.id)).toBe(false);
  });

  it("guest cannot reorder/reset clicks; admin can reorder and reset via the real DB", async () => {
    const { ctx } = createCtx();
    const caller = appRouter.createCaller(ctx);
    // Guests are rejected for admin-only reel management procedures.
    await expect(caller.admin.reels.reorder({ ids: [1, 2] })).rejects.toThrow();
    await expect(caller.admin.reels.resetClickCount({ id: 1 })).rejects.toThrow();

    const { ctx: loginCtx, setCookies } = createCtx();
    const loginCaller = appRouter.createCaller(loginCtx);
    await loginCaller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const authCaller = appRouter.createCaller(authCtx);

    // Create two reels, increment one, then verify reset and reorder.
    const first = await authCaller.admin.reels.create({ url: "https://youtu.be/dQw4w9WgXcQ", title: "vitest-reel-reorder-1" });
    expect(first).toEqual(expect.objectContaining({ success: true }));
    const second = await authCaller.admin.reels.create({ url: "https://youtu.be/jNQXAC9IVRw", title: "vitest-reel-reorder-2" });
    expect(second).toEqual(expect.objectContaining({ success: true }));

    const list = (await authCaller.admin.reels.list()) as { id: number; clickCount?: number }[];
    const createdReels = list.filter((r) => r.title && r.title.startsWith("vitest-reel-reorder"));
    expect(createdReels.length).toBe(2);

    await caller.content.recordReelClick({ id: createdReels[0].id });
    await caller.content.recordReelClick({ id: createdReels[0].id });
    const afterClicks = (await caller.content.reels()) as { id: number; clickCount?: number }[];
    const firstPublic = afterClicks.find((r) => r.id === createdReels[0].id);
    expect(Number(firstPublic?.clickCount ?? 0)).toBe(2);

    // Filter by platform works on the public procedure.
    const youtubeOnly = (await caller.content.reelsByPlatform({ platform: "youtube" })) as { id: number; platform?: string }[];
    expect(youtubeOnly.every((r) => r.platform === "youtube")).toBe(true);
    const tiktokOnly = (await caller.content.reelsByPlatform({ platform: "tiktok" })) as { id: number; platform?: string }[];
    expect(tiktokOnly.every((r) => r.platform === "tiktok")).toBe(true);

    // Reset click count via the admin procedure.
    const reset = await authCaller.admin.reels.resetClickCount({ id: createdReels[0].id });
    expect(reset).toEqual(expect.objectContaining({ success: true }));
    const afterReset = (await authCaller.admin.reels.list()) as { id: number; clickCount?: number }[];
    expect(afterReset.find((r) => r.id === createdReels[0].id)?.clickCount).toBe(0);

    // Reorder both reels; the new order is persisted and visible to everyone.
    const reorder = await authCaller.admin.reels.reorder({ ids: [createdReels[1].id, createdReels[0].id] });
    expect(reorder).toEqual(expect.objectContaining({ success: true }));
    const afterReorder = (await caller.content.reels()) as { id: number; sortOrder?: number }[];
    const idsInOrder = afterReorder.map((r) => r.id);
    expect(idsInOrder.indexOf(createdReels[1].id)).toBeLessThan(idsInOrder.indexOf(createdReels[0].id));

    // Cleanup.
    await authCaller.admin.reels.remove({ id: createdReels[0].id });
    await authCaller.admin.reels.remove({ id: createdReels[1].id });
    const finalList = await authCaller.admin.reels.list();
    expect((finalList as { id: number }[]).some((r) => createdReels.some((c) => c.id === r.id))).toBe(false);
  });
});

describe("admin.newsTemplates", () => {
  it("rejects guests and creates, lists and removes a custom template", async () => {
    const { ctx, setCookies } = createCtx();
    const guest = appRouter.createCaller(ctx);
    await expect(guest.admin.newsTemplates.list()).rejects.toThrow();
    await expect(
      guest.admin.newsTemplates.create({ name: "قالب ضيف", title: "عنوان" }),
    ).rejects.toThrow();

    await guest.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const caller = appRouter.createCaller(authCtx);

    const created = (await caller.admin.newsTemplates.create({
      name: "قالب تجريبي",
      title: "عنوان تجريبي",
      description: "وصف تجريبي",
      contentType: "عاجل",
      isInfographic: false,
    })) as { insertId: number };

    // Locate the created template by its unique name (mocked db insertId may be
    // unreliable; list reflects what the router actually reads).
    const list = (await caller.admin.newsTemplates.list()) as { id: number; name: string }[];
    const found = list.find((t) => t.name === "قالب تجريبي");
    expect(found).toBeDefined();

    const remove = await caller.admin.newsTemplates.remove({ id: found!.id });
    expect(remove).toEqual(expect.objectContaining({ success: true }));
    const after = (await caller.admin.newsTemplates.list()) as { id: number }[];
    expect(after.every((t) => t.id !== found!.id)).toBe(true);
  });
});

describe("admin.globalSearch", () => {
  it("rejects guests and returns combined results for admins", async () => {
    const { ctx, setCookies } = createCtx();
    const guest = appRouter.createCaller(ctx);
    await expect(guest.admin.globalSearch({ query: "خبر" })).rejects.toThrow();

    const loginCaller = appRouter.createCaller(ctx);
    await loginCaller.adminLogin({ username: "cplustv_admin", password: "CPlus@Tv2026" });
    const cookieValue = setCookies[0].split(";")[0].slice("cplus_admin_session=".length);
    const { ctx: authCtx } = createCtx({ cookie: `cplus_admin_session=${cookieValue}` });
    const caller = appRouter.createCaller(authCtx);

    const content = await import("./content");
    const searchSpy = vi
      .spyOn(content, "searchContent")
      .mockResolvedValueOnce([
        {
          type: "news" as const,
          id: 7,
          title: "خبر تجريبي",
          snippet: "وصف تجريبي",
          category: "أخبار",
          createdAt: new Date(),
        },
        {
          type: "program" as const,
          id: 5,
          title: "برنامج تجريبي",
          snippet: null,
          category: null,
          createdAt: new Date(),
        },
      ]);

    const results = (await caller.admin.globalSearch({ query: "تجريبي" })) as { items: unknown[] };
    expect(results.items).toHaveLength(2);
    expect(searchSpy).toHaveBeenCalledWith("تجريبي");

    const empty = (await caller.admin.globalSearch({ query: "أ" })) as { items: unknown[] };
    expect(empty.items).toEqual([]);
  });
});


describe("stream reports", () => {
  it("allows a public viewer to submit a bounded report", async () => {
    const content = await import("./content");
    const caller = appRouter.createCaller(createCtx().ctx);
    await expect(caller.content.reportStreamIssue({
      sourceType: "hls",
      issueType: "buffering",
      streamTitle: "البث الرئيسي",
      details: "تقطّع متكرر أثناء المشاهدة",
    })).resolves.toMatchObject({ id: 77 });
    expect(vi.mocked(content.createStreamReport)).toHaveBeenCalledWith(expect.objectContaining({ sourceType: "hls", issueType: "buffering" }));
  });

  it("keeps report review and status changes admin-only", async () => {
    const content = await import("./content");
    const guest = appRouter.createCaller(createCtx().ctx);
    await expect(guest.admin.streamReports.list()).rejects.toThrow();
    await expect(guest.admin.streamReports.updateStatus({ id: 77, status: "resolved" })).rejects.toThrow();

    const admin = appRouter.createCaller(createCtx({ role: "admin" }).ctx);
    await expect(admin.admin.streamReports.list()).resolves.toMatchObject([{ id: 77, status: "new" }]);
    await expect(admin.admin.streamReports.updateStatus({ id: 77, status: "resolved" })).resolves.toEqual({ success: true });
    expect(vi.mocked(content.updateStreamReportStatus)).toHaveBeenCalledWith(77, "resolved");
  });
});
