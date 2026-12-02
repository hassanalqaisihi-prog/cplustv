/** Shared helpers for resolving reel embed URLs across client and server. */

export type ReelPlatform = "youtube" | "tiktok" | "instagram" | "unknown";

/** Detect the hosting platform of a reel URL. */
export function detectReelPlatform(url: string): ReelPlatform {
  const u = url.trim().toLowerCase();
  if (/(?:youtube\.com|youtu\.be)/.test(u)) return "youtube";
  if (/tiktok\.com/.test(u)) return "tiktok";
  if (/instagram\.com/.test(u)) return "instagram";
  return "unknown";
}

const PLATFORM_LABELS: Record<ReelPlatform, string> = {
  youtube: "يوتيوب",
  tiktok: "تيك توك",
  instagram: "إنستغرام",
  unknown: "غير معروف",
};

/** Arabic label of a platform id for display. */
export function reelPlatformLabel(platform: ReelPlatform | string): string {
  return PLATFORM_LABELS[platform as ReelPlatform] ?? platform;
}

/** Resolve an embed URL and media id for a given reel URL/platform. */
export function resolveReelEmbed(url: string, platform: string): { embedUrl: string | null; mediaId: string | null } {
  const u = url.trim();
  let embedUrl: string | null = null;
  let mediaId: string | null = null;
  if (platform === "youtube") {
    const m = u.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);
    if (m) {
      mediaId = m[1];
      embedUrl = `https://www.youtube.com/embed/${m[1]}`;
    }
  } else if (platform === "tiktok") {
    const m = u.match(/tiktok\.com\/(?:[^/]*\/)*video\/(\d+)/);
    if (m) {
      mediaId = m[1];
      embedUrl = `https://www.tiktok.com/player/v1/${m[1]}`;
    }
  } else if (platform === "instagram") {
    const m = u.match(/instagram\.com\/(?:reel|p|reels)\/([\w-]+)/);
    if (m) {
      mediaId = m[1];
      embedUrl = `https://www.instagram.com/reel/${m[1]}/embed/`;
    }
  }
  return { embedUrl, mediaId };
}
