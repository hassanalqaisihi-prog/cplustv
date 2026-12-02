/**
 * كشف نوع رابط البث المباشر والتحقق منه، وتوليد رابط التضمين المناسب.
 * يُستخدم في الخادم (عند الحفظ من لوحة التحكم) وفي الواجهة (عند التشغيل).
 */
export const STREAM_SOURCE_TYPES = ["youtube", "hls", "facebook", "video", "iframe"] as const;
export type StreamKind = (typeof STREAM_SOURCE_TYPES)[number];

export const STREAM_SOURCE_LABELS: Record<StreamKind, string> = {
  youtube: "YouTube",
  hls: "HLS / m3u8",
  facebook: "Facebook Live",
  video: "فيديو مباشر (mp4)",
  iframe: "رابط تضمين (iframe)",
};

/** رابط التشغيل الفعلي لمصدر محفوظ؛ يعيد الرابط كما هو إذا تعذّر الكشف. */
export function streamEmbedUrl(url: string): string {
  const r = detectStream(url);
  return r.ok ? r.embedUrl : url;
}

export type StreamDetection =
  | { ok: true; kind: StreamKind; embedUrl: string; note?: string }
  | { ok: false; error: string };

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

function youtubeEmbed(u: URL): StreamDetection {
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (u.pathname === "/watch") id = u.searchParams.get("v");
  else {
    const m = u.pathname.match(/^\/(?:live|embed|shorts)\/([^/?#]+)/);
    if (m) id = m[1];
  }
  if (id && YT_ID.test(id)) {
    return { ok: true, kind: "youtube", embedUrl: `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&playsinline=1` };
  }
  const channel = u.pathname.match(/^\/channel\/(UC[A-Za-z0-9_-]{22})/);
  if (channel) {
    return { ok: true, kind: "youtube", embedUrl: `https://www.youtube.com/embed/live_stream?channel=${channel[1]}&autoplay=1&mute=1` };
  }
  if (/^\/@[^/]+/.test(u.pathname)) {
    return { ok: false, error: "رابط صفحة القناة (@) لا يُضمَّن مباشرة. افتح البث في يوتيوب وانسخ رابط البث نفسه (youtube.com/live/... أو watch?v=...)، أو استخدم رابط القناة بصيغة /channel/UC..." };
  }
  return { ok: false, error: "لم أتعرّف على معرّف فيديو يوتيوب في هذا الرابط." };
}

function facebookEmbed(u: URL): StreamDetection {
  if (u.pathname.startsWith("/plugins/video.php")) {
    return { ok: true, kind: "facebook", embedUrl: u.toString() };
  }
  if (/\/videos\/|\/watch|\/live|fb\.watch/.test(u.hostname + u.pathname)) {
    const href = encodeURIComponent(u.toString());
    return {
      ok: true,
      kind: "facebook",
      embedUrl: `https://www.facebook.com/plugins/video.php?href=${href}&show_text=false&autoplay=true&mute=true`,
      note: "يجب أن يكون البث عاماً (Public) في فيسبوك وإلا لن يظهر.",
    };
  }
  return { ok: false, error: "رابط فيسبوك هذا ليس رابط فيديو أو بث. انسخ رابط البث نفسه (يحتوي /videos/ أو fb.watch)." };
}

export function detectStream(raw: string): StreamDetection {
  const input = (raw ?? "").trim();
  if (!input) return { ok: false, error: "أدخل رابط البث." };
  let u: URL;
  try {
    u = new URL(input);
  } catch {
    return { ok: false, error: "الرابط غير صالح. يجب أن يبدأ بـ https://" };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    return { ok: false, error: "يُقبل فقط رابط http أو https." };
  }
  const host = u.hostname.replace(/^www\.|^m\./, "").toLowerCase();
  const path = u.pathname.toLowerCase();

  if (host === "youtube.com" || host === "youtu.be" || host === "youtube-nocookie.com") return youtubeEmbed(u);
  if (host === "facebook.com" || host === "fb.watch" || host === "web.facebook.com") return facebookEmbed(u);
  if (host === "instagram.com" || host === "tiktok.com") {
    return { ok: false, error: "إنستغرام وتيك توك لا يسمحان بتضمين البث المباشر في المواقع. استخدم يوتيوب أو فيسبوك أو رابط m3u8." };
  }
  if (/\.m3u8$/.test(path)) {
    if (u.protocol === "http:") return { ok: false, error: "رابط m3u8 يجب أن يكون https وإلا سيحظره المتصفح على موقع آمن." };
    return { ok: true, kind: "hls", embedUrl: u.toString() };
  }
  if (/\.(mp4|webm|ogg|ogv)$/.test(path)) {
    return { ok: true, kind: "video", embedUrl: u.toString() };
  }
  if (u.protocol === "http:") return { ok: false, error: "روابط التضمين يجب أن تكون https." };
  return {
    ok: true,
    kind: "iframe",
    embedUrl: u.toString(),
    note: "سيُعرض الرابط داخل إطار. إذا ظهر فارغاً فالمزوّد يمنع التضمين ويجب استخدام رابط تضمين (embed) منه.",
  };
}
