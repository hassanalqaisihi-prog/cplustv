import { afterEach, describe, expect, it } from "vitest";
import type { TrpcContext } from "./_core/context";
import { detectImageType, normalizeLaunchWaitlistEmail } from "./content";
import { hashPasswordV2, verifyPasswordV2 } from "./content";
import { appRouter, checkRateLimit, rateLimitStore } from "./routers";

function mockCtx(ip?: string, forwardedFor?: string): TrpcContext {
  const headers: Record<string, unknown> = {};
  if (forwardedFor) headers["x-forwarded-for"] = forwardedFor;
  return {
    user: null,
    req: {
      ip,
      headers,
      protocol: "https",
    } as unknown as TrpcContext["req"],
    res: {
      setHeader: () => {},
      clearCookie: () => {},
    } as unknown as TrpcContext["res"],
  };
}

describe("MIME validation (magic bytes)", () => {
  it("accepts valid PNG magic bytes", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(detectImageType(png)?.ext).toBe("png");
  });
  it("accepts valid JPEG magic bytes", () => {
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    expect(detectImageType(jpg)?.ext).toBe("jpg");
  });
  it("accepts valid WebP magic bytes", () => {
    const webp = Buffer.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(detectImageType(webp)?.ext).toBe("webp");
  });
  it("accepts valid GIF magic bytes", () => {
    const gif = Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
    expect(detectImageType(gif)?.ext).toBe("gif");
  });
  it("rejects executable/non-image content", () => {
    const exe = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x00, 0x00, 0x00, 0x00]);
    expect(detectImageType(exe)).toBeNull();
  });
  it("rejects random bytes", () => {
    expect(detectImageType(Buffer.from("not an image at all"))).toBeNull();
  });
});

describe("admin password upgrade (PBKDF2 v2)", () => {
  it("hashes with random salt and verifies", async () => {
    const a = await hashPasswordV2("secret123");
    const b = await hashPasswordV2("secret123");
    expect(a).not.toBe(b); // different salts
    expect(a.startsWith("pbkdf2v1$")).toBe(true);
    expect(await verifyPasswordV2("secret123", a)).toBe(true);
    expect(await verifyPasswordV2("wrong", a)).toBe(false);
  });
  it("rejects legacy unsalted SHA-256 hashes", async () => {
    const { createHash } = await import("node:crypto");
    const v1 = createHash("sha256").update("cplus-admin-pw:old123").digest("hex");
    expect(await verifyPasswordV2("old123", v1)).toBe(false);
    expect(await verifyPasswordV2("wrong", v1)).toBe(false);
  });
});

describe("rate limiting behaviour (pure check)", () => {
  afterEach(() => {
    rateLimitStore.clear();
  });

  it("allows up to max attempts then blocks", () => {
    const opts = { windowMs: 60_000, max: 10 };
    for (let i = 0; i < 10; i += 1) {
      expect(checkRateLimit("login:1.2.3.4", opts)).toBe(true);
    }
    expect(checkRateLimit("login:1.2.3.4", opts)).toBe(false);
    expect(checkRateLimit("login:1.2.3.4", opts)).toBe(false);
  });

  it("tracks IPs separately", () => {
    const opts = { windowMs: 60_000, max: 5 };
    for (let i = 0; i < 5; i += 1) checkRateLimit("login:ip-a", opts);
    expect(checkRateLimit("login:ip-a", opts)).toBe(false);
    expect(checkRateLimit("login:ip-b", opts)).toBe(true);
  });

  it("resets after the window expires", () => {
    const opts = { windowMs: 1000, max: 2 };
    expect(checkRateLimit("login:x", opts, 0)).toBe(true);
    expect(checkRateLimit("login:x", opts, 500)).toBe(true);
    expect(checkRateLimit("login:x", opts, 900)).toBe(false);
    // after expiry the counter restarts
    expect(checkRateLimit("login:x", opts, 2000)).toBe(true);
  });

});
