import { describe, expect, it } from "vitest";
import {
  clampPlayerSpeed,
  clampPlayerVolume,
  getHlsQualityLabel,
  getPlayerQualityLabel,
  getRecoveryDelayMs,
  isHlsUrl,
  normaliseStreamSource,
  readStoredPlayerQuality,
  readStoredPlayerSpeed,
  PLAYER_QUALITY_STORAGE_KEY,
  PLAYER_SPEED_STORAGE_KEY,
} from "./professionalPlayer";

describe("professional player helpers", () => {
  it("clamps invalid and out-of-range volume values", () => {
    expect(clampPlayerVolume(-10)).toBe(0);
    expect(clampPlayerVolume(140)).toBe(100);
    expect(clampPlayerVolume(Number.NaN)).toBe(75);
  });

  it("labels automatic quality honestly", () => {
    expect(getPlayerQualityLabel("auto", true)).toBe("تلقائي");
    expect(getPlayerQualityLabel("auto", false)).toBe("مصدر البث");
    expect(getPlayerQualityLabel("hd1080")).toBe("1080p");
  });

  it("uses bounded exponential recovery delays", () => {
    expect(getRecoveryDelayMs(1)).toBe(1000);
    expect(getRecoveryDelayMs(3)).toBe(4000);
    expect(getRecoveryDelayMs(20)).toBe(30000);
  });

  it("detects HLS URLs and preserves explicit source choices", () => {
    expect(isHlsUrl("https://cdn.example/live/index.m3u8?token=demo")).toBe(true);
    expect(isHlsUrl("https://youtube.com/watch?v=demo")).toBe(false);
    expect(normaliseStreamSource(undefined, "https://cdn.example/live/index.m3u8")).toBe("hls");
    expect(normaliseStreamSource("youtube", "https://cdn.example/live/index.m3u8")).toBe("hls");
    expect(normaliseStreamSource("hls", "https://example.com/live")).toBe("hls");
  });

  it("formats real HLS levels without inventing unsupported qualities", () => {
    expect(getHlsQualityLabel({ height: 720 }, 0)).toBe("720p");
    expect(getHlsQualityLabel({ bitrate: 1_500_000 }, 1)).toBe("1.5 Mbps");
    expect(getHlsQualityLabel({}, 2)).toBe("جودة 3");
  });

  it("reads and clamps persisted speed and quality preferences", () => {
    const storage = new Map<string, string>([
      [PLAYER_SPEED_STORAGE_KEY, "1.6"],
      [PLAYER_QUALITY_STORAGE_KEY, "3"],
    ]);
    const adapter = { getItem: (key: string) => storage.get(key) ?? null };
    expect(readStoredPlayerSpeed(adapter)).toBe(1.5);
    expect(readStoredPlayerQuality(adapter)).toBe("3");
    expect(clampPlayerSpeed(99)).toBe(2);
    expect(readStoredPlayerQuality({ getItem: () => "invalid" })).toBe("auto");
  });
});
