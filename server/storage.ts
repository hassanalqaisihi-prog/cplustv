/**
 * تخزين الملفات على Cloudflare KV (مجاني ولا يحتاج بطاقة دفع).
 * كل ملف يُخدَّم من المسار /media/<key> عبر الـ Worker.
 * الحد الأقصى لحجم القيمة في KV هو 25MB، وواجهة الرفع تقيّد الصور بـ 5MB والصوت بـ 10MB.
 */
import { requireCfEnv } from "./_core/cfEnv";

export const MEDIA_PREFIX = "/media/";
const MAX_BYTES = 25 * 1024 * 1024;

function normalizeKey(relKey: string): string {
  return relKey.replace(/^\/+/, "").replace(/^media\//, "").replace(/\.\.+/g, ".").replace(/[^a-zA-Z0-9/_.\-]/g, "_");
}

function appendHashSuffix(relKey: string): string {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}

function toBytes(data: Uint8Array | ArrayBuffer | string): Uint8Array {
  if (typeof data === "string") return new TextEncoder().encode(data);
  return data instanceof Uint8Array ? data : new Uint8Array(data);
}

export async function storagePut(
  relKey: string,
  data: Uint8Array | ArrayBuffer | string,
  contentType = "application/octet-stream",
): Promise<{ key: string; url: string }> {
  const bytes = toBytes(data);
  if (bytes.byteLength > MAX_BYTES) throw new Error("الملف أكبر من الحد المسموح (25MB)");
  const key = appendHashSuffix(normalizeKey(relKey));
  await requireCfEnv().MEDIA.put(key, bytes, { metadata: { contentType } });
  return { key, url: `${MEDIA_PREFIX}${key}` };
}

/** في KV الملفات تُخدَّم من الموقع نفسه، فالرابط "الموقّع" هو الرابط العام. */
export async function storageGetSignedUrl(relKey: string): Promise<string> {
  return `${MEDIA_PREFIX}${normalizeKey(relKey)}`;
}

/** يقرأ ملفاً مخزّناً (للخدمة عبر /media/* ولتفريغ الرسائل الصوتية). */
export async function storageGet(relKey: string): Promise<{ body: ArrayBuffer; contentType: string } | null> {
  const result = await requireCfEnv().MEDIA.getWithMetadata<{ contentType?: string }>(normalizeKey(relKey), "arrayBuffer");
  if (!result.value) return null;
  return { body: result.value, contentType: result.metadata?.contentType ?? "application/octet-stream" };
}

export function mediaKeyFromUrl(url: string): string | null {
  const index = url.indexOf(MEDIA_PREFIX);
  return index === -1 ? null : url.slice(index + MEDIA_PREFIX.length);
}
