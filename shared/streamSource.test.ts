import { describe, expect, it } from "vitest";
import { detectStream } from "./streamSource";

describe("detectStream", () => {
  it("youtube live/watch/short links", () => {
    for (const u of ["https://www.youtube.com/live/dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"]) {
      const r = detectStream(u);
      expect(r.ok && r.kind).toBe("youtube");
      expect(r.ok && r.embedUrl).toContain("/embed/dQw4w9WgXcQ");
    }
  });
  it("rejects @handle with clear error", () => {
    const r = detectStream("https://www.youtube.com/@cplus_tv");
    expect(r.ok).toBe(false);
  });
  it("facebook video", () => {
    const r = detectStream("https://www.facebook.com/cplustv1/videos/123456789/");
    expect(r.ok && r.kind).toBe("facebook");
  });
  it("hls https only", () => {
    expect(detectStream("https://cdn.x.com/live/index.m3u8?t=1")).toMatchObject({ ok: true, kind: "hls" });
    expect(detectStream("http://cdn.x.com/live/index.m3u8").ok).toBe(false);
  });
  it("mp4, iframe, instagram, garbage", () => {
    expect(detectStream("https://x.com/a.mp4")).toMatchObject({ kind: "video" });
    expect(detectStream("https://player.example.com/embed/1")).toMatchObject({ kind: "iframe" });
    expect(detectStream("https://www.instagram.com/cplus_tv/").ok).toBe(false);
    expect(detectStream("not a url").ok).toBe(false);
    expect(detectStream("").ok).toBe(false);
  });
});
