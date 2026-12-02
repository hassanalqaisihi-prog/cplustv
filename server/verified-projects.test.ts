import { describe, it, expect } from "vitest";
import { insertedId } from "./dbCompat";
import { appRouter } from "./routers";
import * as content from "./content";

import { getDb } from "./db";
import { ads } from "../drizzle/schema";
import { eq } from "drizzle-orm";

// Set the rate-limit bypass so tests are never blocked.
process.env.CPLUS_RATE_LIMIT_BYPASS = "1";

function makeCtx() {
  const headers: Record<string, string> = {};
  const req = {
    headers,
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    setHeader: (name: string, value: string) => {
      if (name === "Set-Cookie") headers.cookie = value;
    },
    getCookieHeader: () => headers.cookie ?? "",
  };
  const ctx = { req, res: { setHeader: req.setHeader }, user: null } as unknown as Parameters<typeof appRouter.createCaller>[0];
  return { caller: appRouter.createCaller(ctx) };
}

async function createTestAd(title: string, createdAtOffsetMs: number, durationMs = 86400_000) {
  const d = await getDb();
  const res = await d
    .insert(ads)
    .values({
      title,
      imageUrl: null,
      adSenseCode: null,
      positionKey: "lamma-verified-projects",
      linkUrl: "https://example.com",
      body: JSON.stringify({ projectName: title, durationMs, requestUserId: null }),
      isActive: 1,
      viewsCount: 0,
      createdAt: Date.now() + createdAtOffsetMs,
    });
  return insertedId(res);
}

describe("verified projects ads: views + directory", () => {
  it("listVerifiedProjectAds returns only non-expired active ads", async () => {
    const now = Date.now();
    const liveId = await createTestAd(`vp_live_${now}`, 86400_000);
    // expired: created ~1s ago with a 100ms duration — now - createdAt (1000ms) > 100ms
    const expiredId = await createTestAd(`vp_expired_${now}`, -1000, 100);

    try {
      const { caller } = makeCtx();
      const listed = await content.listVerifiedProjectAds();
      const ids = listed.map(a => a.id);
      expect(ids).toContain(liveId);
      expect(ids).not.toContain(expiredId);
    } finally {
      const d = await getDb();
      await d.delete(ads).where(eq(ads.id, liveId));
      await d.delete(ads).where(eq(ads.id, expiredId));
    }
  });

  it("recordAdImpression increments viewsCount and list reflects it", async () => {
    const now = Date.now();
    const adId = await createTestAd(`vp_views_${now}`, 0);

    try {
      const { caller } = makeCtx();
      const r1 = await caller.content.verifiedAds.recordImpression({ adId });
      const r2 = await caller.content.verifiedAds.recordImpression({ adId });
      expect(r1.views).toBe(1);
      expect(r2.views).toBe(2);

      const d = await getDb();
      const rows = await d.select({ viewsCount: ads.viewsCount }).from(ads).where(eq(ads.id, adId));
      expect(rows[0].viewsCount).toBe(2);
    } finally {
      const d = await getDb();
      await d.delete(ads).where(eq(ads.id, adId));
    }
  });

  it("recordAdImpression returns views:0 for invalid ids", async () => {
    const { caller } = makeCtx();
    const bad = await caller.content.verifiedAds.recordImpression({ adId: -5 });
    expect(bad.views).toBe(0);
  });

  it("lamma.verifiedProjects.list is public and exposes linkUrl, title, ownerVerified", async () => {
    const now = Date.now();
    const adId = await createTestAd(`vp_lamma_${now}`, 0);

    try {
      const { caller } = makeCtx();
      const listed = await caller.lamma.verifiedProjects.list();
      const item = listed.items.find(a => a.id === adId);
      expect(item).toBeTruthy();
      expect(item).toHaveProperty("linkUrl");
      expect(item).toHaveProperty("title");
      expect(item).toHaveProperty("ownerVerified");
      expect(["blue", "gold"]).toContain(item!.ownerVerified);
    } finally {
      const d = await getDb();
      await d.delete(ads).where(eq(ads.id, adId));
    }
  });

  it("lamma.users.updateCoverImage sets and clears the cover via a lamma session", async () => {
    // Create a lamma account, then login on the same req so the session cookie is set, then set/clear the cover.
    const rand = Date.now();
    const { caller } = makeCtx();
    await caller.lamma.auth.register({ username: `cover_u_${rand}`, password: "coverPass123", displayName: "Cover U", email: "cover_u@example.com" });

    const headers: Record<string, string> = {};
    const req = {
      headers,
      ip: "127.0.0.1",
      socket: { remoteAddress: "127.0.0.1" },
      setHeader: (name: string, value: string) => {
        if (name === "Set-Cookie") headers.cookie = value;
      },
      getCookieHeader: () => headers.cookie ?? "",
    };
    const lammaReq = req as unknown as import("./lamma").LammaReq;
    const ctx2 = { req: lammaReq, res: { setHeader: lammaReq.setHeader }, user: null } as unknown as Parameters<typeof appRouter.createCaller>[0];
    const lc = appRouter.createCaller(ctx2);
    // Login through the same caller/req so the session cookie lands in lammaReq.headers.cookie.
    await lc.lamma.auth.login({ username: `cover_u_${rand}`, password: "coverPass123" });

    const me0 = await lc.lamma.auth.me();
    expect(me0.user.coverImage).toBeNull();

    const setRes = await lc.lamma.users.updateCoverImage({ coverImage: "/media/lamma/cover-test.png" });
    expect(setRes.success).toBe(true);
    const me1 = await lc.lamma.auth.me();
    expect(me1.user.coverImage).toBe("/media/lamma/cover-test.png");

    const clearRes = await lc.lamma.users.updateCoverImage({ clearCover: true });
    expect(clearRes.success).toBe(true);
    const me2 = await lc.lamma.auth.me();
    expect(me2.user.coverImage).toBeNull();
  }, 30_000);

  it("lamma.verifiedProjects.recordImpression delegates to content.recordAdImpression", async () => {
    const now = Date.now();
    const adId = await createTestAd(`vp_lamma_imp_${now}`, 0);

    try {
      const { caller } = makeCtx();
      const r = await caller.lamma.verifiedProjects.recordImpression({ adId });
      expect(r.views).toBeGreaterThanOrEqual(1);
    } finally {
      const d = await getDb();
      await d.delete(ads).where(eq(ads.id, adId));
    }
  });
});
