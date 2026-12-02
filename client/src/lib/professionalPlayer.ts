import { detectStream, type StreamKind } from "@shared/streamSource";

export type PlayerQuality = "auto" | "highres" | "hd1080" | "hd720" | "large";
export type HlsQualityPreference = "auto" | `${number}`;
export type PlayerSpeed = 0.5 | 0.75 | 1 | 1.25 | 1.5 | 1.75 | 2;

export const PLAYER_QUALITY_STORAGE_KEY = "cplus-player-quality";
export const PLAYER_SPEED_STORAGE_KEY = "cplus-player-speed";
export const PLAYER_VOLUME_STORAGE_KEY = "cplus-player-volume";
export const PLAYER_MUTED_STORAGE_KEY = "cplus-player-muted";

export const PLAYER_SPEED_OPTIONS: PlayerSpeed[] = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export function clampPlayerVolume(value: number) {
  if (!Number.isFinite(value)) return 75;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function clampPlayerSpeed(value: number): PlayerSpeed {
  if (!Number.isFinite(value)) return 1;
  const nearest = PLAYER_SPEED_OPTIONS.reduce((best, option) =>
    Math.abs(option - value) < Math.abs(best - value) ? option : best,
  );
  return nearest;
}

export function readStoredPlayerSpeed(storage: Pick<Storage, "getItem"> | null | undefined): PlayerSpeed {
  const raw = storage?.getItem(PLAYER_SPEED_STORAGE_KEY);
  return clampPlayerSpeed(Number(raw));
}

export function readStoredPlayerQuality(storage: Pick<Storage, "getItem"> | null | undefined): string {
  const raw = storage?.getItem(PLAYER_QUALITY_STORAGE_KEY);
  if (!raw || raw === "auto") return "auto";
  if (/^(?:highres|hd1080|hd720|large)$/.test(raw)) return raw;
  if (/^\d+$/.test(raw)) return raw;
  return "auto";
}

export function getPlayerQualityLabel(quality: PlayerQuality, autoQuality = true) {
  if (quality === "auto") return autoQuality ? "تلقائي" : "مصدر البث";
  const labels: Record<Exclude<PlayerQuality, "auto">, string> = {
    highres: "أعلى جودة",
    hd1080: "1080p",
    hd720: "720p",
    large: "480p",
  };
  return labels[quality];
}

export function getHlsQualityLabel(level: { height?: number; bitrate?: number }, index: number) {
  if (Number.isFinite(level.height) && Number(level.height) > 0) return `${level.height}p`;
  if (Number.isFinite(level.bitrate) && Number(level.bitrate) > 0) {
    const mbps = Number(level.bitrate) / 1_000_000;
    return `${mbps >= 1 ? mbps.toFixed(1) : Math.round(Number(level.bitrate) / 1000)} ${mbps >= 1 ? "Mbps" : "kbps"}`;
  }
  return `جودة ${index + 1}`;
}

export function getRecoveryDelayMs(attempt: number) {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  return Math.min(30_000, 1_000 * 2 ** (safeAttempt - 1));
}

export function isHlsUrl(url: string) {
  return /\.m3u8(?:$|[?#])/i.test(url.trim());
}

export function normaliseStreamSource(sourceType: StreamKind | undefined, url: string): StreamKind {
  if (sourceType === "hls" || isHlsUrl(url)) return "hls";
  if (sourceType && sourceType !== "youtube") return sourceType;
  if (!sourceType) {
    const detected = detectStream(url);
    if (detected.ok) return detected.kind;
  }
  return "youtube";
}
