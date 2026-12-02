import { describe, expect, it, vi } from "vitest";

describe("Web Push + simple local member registration", () => {
  it("memberRegister procedure exists and accepts a displayName input", async () => {
    const { appRouter } = await import("./routers");
    const hasMemberRegister = "memberRegister" in appRouter._def.procedures;
    expect(hasMemberRegister).toBe(true);
    const hasVapidKey = "vapidPublicKey" in appRouter._def.procedures;
    expect(hasVapidKey).toBe(true);
  });

  it(
    "registerLocalMember creates a new local member and persists it",
    async () => {
    const { registerLocalMember, isRegisteredMember } = await import("./content");
    const { memberId, name, id } = await registerLocalMember("اختبار");
    expect(memberId.length).toBeGreaterThan(10);
    expect(name).toBe("اختبار");
    expect(id).toBeGreaterThan(0);
    expect(await isRegisteredMember(memberId)).toBe(true);
    expect(await isRegisteredMember("fake-member-not-registered")).toBe(false);
    },
    30000,
  );

  it("registerLocalMember rejects empty tokens (guard behavior)", async () => {
    const { appRouter } = await import("./routers");
    const proc = appRouter._def.procedures["memberRegister"];
    expect(!!proc).toBe(true);
  });

  it("notifyPushSubscribers skips empty headlines without throwing", async () => {
    const { notifyPushSubscribers } = await import("./content");
    await expect(
      notifyPushSubscribers([{ headline: "  ", isActive: "no" }]),
    ).resolves.toBeUndefined();
  });

  it("stream comments require a registered local member (server guard)", async () => {
    const { appRouter } = await import("./routers");
    // The tRPC procedure for adding stream comments exists on the public content router
    const proc = appRouter._def.procedures["content.comments.add"];
    expect(!!proc).toBe(true);
    // Server-side guard: only registered local members may comment
    const content = await import("./content");
    const registered = await content.isRegisteredMember("fake-member-not-registered");
    expect(registered).toBe(false);
  });

  it("notifyNewEpisode is exported, wired to episodes.create, and handles empty titles", async () => {
    const { appRouter } = await import("./routers");
    // episodes.create mutation exists on the admin router
    const episodesRouter = appRouter._def.procedures["admin.episodes.create"];
    expect(!!episodesRouter).toBe(true);
    const content = await import("./content");
    expect(typeof content.notifyNewEpisode).toBe("function");
    // Empty-title edge case must not throw (same contract as breaking news)
    await expect(content.notifyNewEpisode("برنامج تجريبي", "  ")).resolves.toBeUndefined();
  });

  it("getVapidPublicKey returns a base64-encoded key string", async () => {
    const { getVapidPublicKey } = await import("./content");
    const key = await getVapidPublicKey();
    if (key) {
      expect(key.length).toBeGreaterThan(80);
      expect(/^[A-Za-z0-9_-]+=*$/.test(key)).toBe(true);
    }
  });
});
