import { and, asc, desc, eq, gte, inArray, isNull, like, lt, or, sql } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";
import { detectStream, type StreamKind } from "@shared/streamSource";
import { hashPassword as hashPasswordPbkdf2, verifyPassword as verifyPasswordPbkdf2 } from "./passwords";
import { insertedId } from "./dbCompat";
import { lookup } from "node:dns/promises";
import { academyCourses, academyLessons, ads, breakingNews, channelSettings, contactSubmissions, instagramPublishLog, news, newsComments, newsPolls, newsPollVotes, newsReactions, newsTemplates, programEpisodes, programSeasons, programs, adminActivityLog, pushSubscriptions, reels, streamPlaylistItems, streamReports, streamReminders, users, videos, visitors, comments, siteEvents, lammaStoryPushPreferences, lammaStoryPushDeliveries } from "../drizzle/schema";
import { getDb } from "./db";
import { notifyOwner } from "./_core/notification";
import { keepAlive } from "./_core/cfEnv";
import { detectReelPlatform, resolveReelEmbed } from "../shared/reels";


function assertDb(db: Awaited<ReturnType<typeof getDb>>) {
  if (!db) throw new Error("Database not available");
  return db;
}

/** Anonymous device fingerprint derived from headers — no PII stored. */
function deviceFingerprintFromHeaders(headers: Record<string, string | undefined>): string {
  const parts = [
    headers["user-agent"] || "",
    headers["accept-language"] || "",
    (headers["cf-connecting-ip"] || headers["x-forwarded-for"] || headers["x-real-ip"] || "unknown").split(",")[0]?.trim() || "unknown",
  ];
  return createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 64);
}

// ============ Anonymous news engagement (no login required) ============

export type NewsReactionCounts = { like: number; thanks: number };

export async function getNewsReactionCounts(newsId: number): Promise<NewsReactionCounts> {
  const db = assertDb(await getDb());
  const rows = await db
    .select({ reactionType: newsReactions.reactionType, count: sql<number>`COUNT(*)` })
    .from(newsReactions)
    .where(eq(newsReactions.newsId, newsId))
    .groupBy(newsReactions.reactionType);
  const counts: NewsReactionCounts = { like: 0, thanks: 0 };
  for (const row of rows) counts[row.reactionType] = Number(row.count ?? 0);
  return counts;
}

export async function recordNewsReaction(newsId: number, reactionType: "like" | "thanks", headers: Record<string, string | undefined>): Promise<{ recorded: boolean; counts: NewsReactionCounts }> {
  const db = assertDb(await getDb());
  const existing = await db.select({ id: newsReactions.id }).from(newsReactions).where(and(eq(newsReactions.newsId, newsId), eq(newsReactions.reactionType, reactionType), eq(newsReactions.deviceFingerprint, deviceFingerprintFromHeaders(headers)))).limit(1);
  if (existing.length > 0) {
    return { recorded: false, counts: await getNewsReactionCounts(newsId) };
  }
  await db.insert(newsReactions).values({ newsId, reactionType, deviceFingerprint: deviceFingerprintFromHeaders(headers) });
  return { recorded: true, counts: await getNewsReactionCounts(newsId) };
}

// ============ Interactive polls inside news articles ============

export type NewsPollOption = { label: string };

export async function getNewsPoll(newsId: number) {
  const db = assertDb(await getDb());
  const rows = await db.select().from(newsPolls).where(and(eq(newsPolls.newsId, newsId), eq(newsPolls.isActive, true))).orderBy(desc(newsPolls.createdAt)).limit(1);
  const poll = rows[0] ?? null;
  if (!poll) return null;
  let options: NewsPollOption[] = [];
  try {
    const parsed = JSON.parse(poll.optionsJson);
    options = Array.isArray(parsed) ? (parsed as NewsPollOption[]) : [];
  } catch {
    options = [];
  }
  const voteRows = await db.select({ optionIndex: newsPollVotes.optionIndex, count: sql<number>`COUNT(*)` }).from(newsPollVotes).where(eq(newsPollVotes.pollId, poll.id)).groupBy(newsPollVotes.optionIndex);
  const votes: number[] = options.map(() => 0);
  for (const row of voteRows) {
    const idx = Number(row.optionIndex);
    if (idx >= 0 && idx < votes.length) votes[idx] = Number(row.count ?? 0);
  }
  const total = votes.reduce((a, b) => a + b, 0);
  return { id: poll.id, newsId: poll.newsId, question: poll.question, options, votes, total };
}

export async function voteNewsPoll(pollId: number, optionIndex: number, headers: Record<string, string | undefined>): Promise<{ recorded: boolean; poll: Awaited<ReturnType<typeof getNewsPoll>> }> {
  const poll = await getNewsPollByRawId(pollId);
  if (!poll) return { recorded: false, poll: null };
  const db = assertDb(await getDb());
  const fingerprint = deviceFingerprintFromHeaders(headers);
  const existing = await db.select({ id: newsPollVotes.id }).from(newsPollVotes).where(and(eq(newsPollVotes.pollId, pollId), eq(newsPollVotes.deviceFingerprint, fingerprint))).limit(1);
  if (existing.length > 0) {
    // One vote per device: allow changing choice without inflating totals
    await db.update(newsPollVotes).set({ optionIndex }).where(and(eq(newsPollVotes.pollId, pollId), eq(newsPollVotes.deviceFingerprint, fingerprint)));
  } else {
    const optionCount = (() => {
      try {
        const parsed = JSON.parse(poll.optionsJson);
        return Array.isArray(parsed) ? parsed.length : 0;
      } catch {
        return 0;
      }
    })();
    if (optionIndex < 0 || optionIndex >= optionCount) return { recorded: false, poll: await getNewsPoll(poll.newsId) };
    await db.insert(newsPollVotes).values({ pollId, optionIndex, deviceFingerprint: fingerprint });
  }
  return { recorded: true, poll: await getNewsPoll(poll.newsId) };
}

async function getNewsPollByRawId(pollId: number) {
  const db = assertDb(await getDb());
  const rows = await db.select().from(newsPolls).where(eq(newsPolls.id, pollId)).limit(1);
  return rows[0] ?? null;
}

// Admin poll management (one active poll per news item; toggling deactivates the previous)
export async function upsertNewsPoll(args: { newsId: number; question: string; options: NewsPollOption[]; pollId?: number | null }) {
  const db = assertDb(await getDb());
  if (args.pollId) {
    await db.update(newsPolls).set({ question: args.question, optionsJson: JSON.stringify(args.options) }).where(eq(newsPolls.id, args.pollId));
    await logAdminActivity({ actor: "admin", action: "update", targetType: "news_poll", targetId: args.pollId, summary: `تعديل استطلاع خبر: ${args.question.slice(0, 60)}` }).catch(() => {});
    return args.pollId;
  }
  // deactivate any previous active poll on this news item
  await db.update(newsPolls).set({ isActive: false }).where(eq(newsPolls.newsId, args.newsId));
  const result = await db.insert(newsPolls).values({ newsId: args.newsId, question: args.question, optionsJson: JSON.stringify(args.options), createdAt: Date.now() });
  const newId = insertedId(result);
  await logAdminActivity({ actor: "admin", action: "create", targetType: "news_poll", targetId: newId, summary: `إضافة استطلاع لخبر: ${args.question.slice(0, 60)}` }).catch(() => {});
  return newId;
}

export async function deleteNewsPoll(pollId: number) {
  const db = assertDb(await getDb());
  await db.delete(newsPollVotes).where(eq(newsPollVotes.pollId, pollId));
  await db.delete(newsPolls).where(eq(newsPolls.id, pollId));
  await logAdminActivity({ actor: "admin", action: "delete", targetType: "news_poll", targetId: pollId, summary: "حذف استطلاع خبر" }).catch(() => {});
}

export async function listNewsPollsForNews(newsId: number) {
  const db = assertDb(await getDb());
  return db.select().from(newsPolls).where(eq(newsPolls.newsId, newsId)).orderBy(desc(newsPolls.createdAt));
}

// Related news is served by getRelatedNews() (editorial keyword ranking) below.

// ============ Channel Settings ============

export async function getAllSettings() {
  const db = assertDb(await getDb());
  const rows = await db.select().from(channelSettings);
  const map: Record<string, string | null> = {};
  for (const r of rows) map[r.settingKey] = r.settingValue;
  return map;
}

// ============ Continuous stream playlist ============

/** Public ordered playlist; the player loops to the first item after the last. */
export async function listStreamPlaylistItems() {
  const db = assertDb(await getDb());
  return db.select().from(streamPlaylistItems).orderBy(streamPlaylistItems.sortOrder, desc(streamPlaylistItems.createdAt));
}

export type StreamSourceType = StreamKind;
export type StreamPlaylistInput = { youtubeUrl: string; youtubeId: string; title: string; sourceType?: StreamSourceType };

export type StreamLinkCheckResult = {
  ok: boolean;
  sourceType: StreamSourceType;
  status: number | null;
  contentType: string | null;
  responseTimeMs: number;
  finalUrl: string | null;
  message: string;
  hls: {
    isManifest: boolean;
    variantCount: number;
    qualities: string[];
    playlistType: "live" | "event" | "vod" | "unknown";
  } | null;
};

const STREAM_PROBE_TIMEOUT_MS = 8_000;
const STREAM_PROBE_MAX_REDIRECTS = 3;

function isBlockedIp(address: string): boolean {
  const normalized = address.toLowerCase().replace(/^\[|\]$/g, "");
  if (normalized === "::1" || normalized.startsWith("fc") || normalized.startsWith("fd") || normalized.startsWith("fe80:")) return true;
  const parts = normalized.split(".").map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

async function assertPublicStreamUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (!/^https?:$/.test(parsed.protocol)) throw new Error("يجب أن يبدأ الرابط بـ http أو https");
  if (parsed.username || parsed.password) throw new Error("لا يمكن استخدام بيانات دخول داخل رابط البث");
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local") || hostname.endsWith(".internal") || isBlockedIp(hostname)) {
    throw new Error("لا يمكن فحص عنوان شبكة داخلي");
  }
  const addresses = await lookup(hostname, { all: true, verbatim: true });
  if (addresses.length === 0 || addresses.some(address => isBlockedIp(address.address))) throw new Error("لا يمكن فحص نطاق يشير إلى شبكة داخلية");
  return parsed;
}

async function fetchStreamProbe(rawUrl: string): Promise<{ response: Response; finalUrl: URL }> {
  let current = await assertPublicStreamUrl(rawUrl);
  for (let redirect = 0; redirect <= STREAM_PROBE_MAX_REDIRECTS; redirect += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), STREAM_PROBE_TIMEOUT_MS);
    try {
      const response = await fetch(current, {
        method: "GET",
        redirect: "manual",
        cache: "no-store",
        headers: { Accept: "application/vnd.apple.mpegurl, application/json, text/plain, */*" },
        signal: controller.signal,
      });
      const location = response.headers.get("location");
      if (location && response.status >= 300 && response.status < 400) {
        if (redirect === STREAM_PROBE_MAX_REDIRECTS) throw new Error("تجاوز الرابط الحد المسموح لإعادة التوجيه");
        current = await assertPublicStreamUrl(new URL(location, current).toString());
        continue;
      }
      return { response, finalUrl: current };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("تعذر فحص الرابط");
}

function parseHlsManifest(text: string) {
  const isManifest = /^\s*#EXTM3U\b/m.test(text);
  const qualities = Array.from(text.matchAll(/#EXT-X-STREAM-INF:([^\n]*)/g)).map(match => {
    const attributes = match[1] ?? "";
    const resolution = attributes.match(/(?:^|,)RESOLUTION=\d+x(\d+)/i)?.[1];
    const bandwidth = attributes.match(/(?:^|,)BANDWIDTH=(\d+)/i)?.[1];
    return resolution ? `${resolution}p` : bandwidth ? `${Math.round(Number(bandwidth) / 1000)} kbps` : "جودة متاحة";
  });
  const playlistType = /#EXT-X-PLAYLIST-TYPE:EVENT/i.test(text) ? "event" : /#EXT-X-PLAYLIST-TYPE:VOD/i.test(text) ? "vod" : isManifest && !/#EXT-X-ENDLIST/i.test(text) ? "live" : "unknown";
  return { isManifest, variantCount: qualities.length, qualities: Array.from(new Set(qualities)), playlistType } as const;
}

export async function validateStreamSource(input: { sourceType: StreamSourceType; url: string }): Promise<StreamLinkCheckResult> {
  const startedAt = Date.now();
  const sourceType = input.sourceType;
  try {
    if (sourceType === "youtube") {
      const url = await assertPublicStreamUrl(input.url);
      if (!/(^|\.)youtube\.com$|(^|\.)youtu\.be$/i.test(url.hostname)) throw new Error("الرابط ليس من نطاق YouTube مدعوم");
      const oembed = new URL("https://www.youtube.com/oembed");
      oembed.searchParams.set("url", url.toString());
      oembed.searchParams.set("format", "json");
      const probe = await fetchStreamProbe(oembed.toString());
      return {
        ok: probe.response.ok,
        sourceType,
        status: probe.response.status,
        contentType: probe.response.headers.get("content-type"),
        responseTimeMs: Date.now() - startedAt,
        finalUrl: probe.finalUrl.toString(),
        message: probe.response.ok ? "رابط YouTube صالح وقابل للفتح" : "لم يتم العثور على فيديو YouTube متاح للرابط",
        hls: null,
      };
    }

    if (sourceType === "facebook" || sourceType === "video" || sourceType === "iframe") {
      const detected = detectStream(input.url);
      if (!detected.ok) throw new Error(detected.error);
      if (detected.kind !== sourceType) throw new Error("نوع المصدر المختار لا يطابق الرابط");
      // فيسبوك يرفض الفحص الآلي غالباً؛ نكتفي بصحة صيغة الرابط ونذكّر بأن البث يجب أن يكون عاماً.
      if (sourceType === "facebook") {
        return { ok: true, sourceType, status: null, contentType: null, responseTimeMs: Date.now() - startedAt, finalUrl: detected.embedUrl, message: `رابط فيسبوك صالح. ${detected.note ?? ""}`.trim(), hls: null };
      }
      const probe = await fetchStreamProbe(input.url);
      const contentType = probe.response.headers.get("content-type");
      let ok = probe.response.ok;
      let message = ok ? "الرابط يعمل" : `الخادم أعاد الحالة ${probe.response.status}`;
      if (ok && sourceType === "video" && contentType && !/^video\/|octet-stream/i.test(contentType)) {
        ok = false;
        message = "الرابط لا يعيد ملف فيديو";
      }
      if (ok && sourceType === "iframe") {
        const xfo = (probe.response.headers.get("x-frame-options") ?? "").toLowerCase();
        const csp = (probe.response.headers.get("content-security-policy") ?? "").toLowerCase();
        const ancestors = csp.match(/frame-ancestors([^;]*)/)?.[1]?.trim() ?? "";
        if (xfo.includes("deny") || xfo.includes("sameorigin") || ancestors === "'none'" || ancestors === "'self'") {
          ok = false;
          message = "هذا الموقع يمنع عرض صفحاته داخل مواقع أخرى (التضمين محظور). استخدم رابط التضمين (embed) الذي يوفره المزوّد.";
        } else {
          message = "الرابط يعمل ولا يمنع التضمين";
        }
      }
      try { await probe.response.body?.cancel(); } catch { /* ignore */ }
      return { ok, sourceType, status: probe.response.status, contentType, responseTimeMs: Date.now() - startedAt, finalUrl: probe.finalUrl.toString(), message, hls: null };
    }

    const url = await assertPublicStreamUrl(input.url);
    if (!/\.m3u8(?:$|[?#])/i.test(url.toString())) throw new Error("رابط HLS يجب أن ينتهي بصيغة m3u8");
    const probe = await fetchStreamProbe(url.toString());
    const body = (await probe.response.text()).slice(0, 512_000);
    const hls = parseHlsManifest(body);
    const ok = probe.response.ok && hls.isManifest;
    return {
      ok,
      sourceType,
      status: probe.response.status,
      contentType: probe.response.headers.get("content-type"),
      responseTimeMs: Date.now() - startedAt,
      finalUrl: probe.finalUrl.toString(),
      message: ok ? `رابط HLS صالح${hls.variantCount ? ` ويحتوي على ${hls.variantCount} مستويات جودة` : ""}` : probe.response.ok ? "استجاب الرابط لكنه لا يحتوي على manifest HLS صالح" : "تعذر الوصول إلى رابط HLS",
      hls,
    };
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    return {
      ok: false,
      sourceType,
      status: null,
      contentType: null,
      responseTimeMs: Date.now() - startedAt,
      finalUrl: null,
      message: timedOut ? "انتهت مهلة فحص الرابط" : error instanceof Error ? error.message : "تعذر فحص الرابط",
      hls: null,
    };
  }
}

async function assertValidStreamPlaylistItem(item: StreamPlaylistInput): Promise<StreamLinkCheckResult> {
  const sourceType = item.sourceType ?? "youtube";
  const result = await validateStreamSource({ sourceType, url: item.youtubeUrl });
  if (!result.ok) {
    throw new Error(`لا يمكن حفظ مصدر البث قبل نجاح الفحص: ${result.message}`);
  }
  return result;
}

export async function validateStreamPlaylistItems(): Promise<{
  ok: boolean;
  checked: number;
  failures: Array<{ id: number; title: string; result: StreamLinkCheckResult }>;
}> {
  const items = await listStreamPlaylistItems();
  const checked = await Promise.all(items.map(async item => ({
    item,
    result: await validateStreamSource({ sourceType: item.sourceType ?? "youtube", url: item.youtubeUrl }),
  })));
  return {
    ok: checked.every(({ result }) => result.ok),
    checked: checked.length,
    failures: checked
      .filter(({ result }) => !result.ok)
      .map(({ item, result }) => ({ id: item.id, title: item.title, result })),
  };
}

export async function createStreamPlaylistItem(item: StreamPlaylistInput) {
  await assertValidStreamPlaylistItem(item);
  const db = assertDb(await getDb());
  const max = await db.select({ m: sql<number>`COALESCE(MAX(${streamPlaylistItems.sortOrder}), -1)` }).from(streamPlaylistItems);
  await db.insert(streamPlaylistItems).values({
    youtubeUrl: item.youtubeUrl,
    youtubeId: item.youtubeId,
    sourceType: item.sourceType ?? "youtube",
    title: item.title,
    sortOrder: Number(max[0]?.m ?? -1) + 1,
  });
  void logAdminActivity({ actor: "admin", action: "create", targetType: "stream", summary: `إضافة رابط لقائمة البث: ${item.title.slice(0, 80)}` }).catch(() => {});
}

export async function updateStreamPlaylistItem(id: number, item: StreamPlaylistInput) {
  await assertValidStreamPlaylistItem(item);
  const db = assertDb(await getDb());
  await db.update(streamPlaylistItems).set({
    youtubeUrl: item.youtubeUrl,
    youtubeId: item.youtubeId,
    sourceType: item.sourceType ?? "youtube",
    title: item.title,
  }).where(eq(streamPlaylistItems.id, id));
}

export async function deleteStreamPlaylistItem(id: number) {
  const db = assertDb(await getDb());
  const rows = await db.select({ title: streamPlaylistItems.title }).from(streamPlaylistItems).where(eq(streamPlaylistItems.id, id)).limit(1);
  await db.delete(streamPlaylistItems).where(eq(streamPlaylistItems.id, id));
  void logAdminActivity({ actor: "admin", action: "delete", targetType: "stream", targetId: id, summary: `حذف رابط من قائمة البث: ${(rows[0]?.title ?? String(id)).slice(0, 80)}` }).catch(() => {});
}

export type StreamIssueType = "buffering" | "no_video" | "audio" | "quality" | "offline" | "other";
export type StreamReportStatus = "new" | "reviewing" | "resolved" | "dismissed";

export async function createStreamReport(input: {
  streamItemId?: number;
  streamTitle?: string;
  sourceType: StreamSourceType;
  issueType: StreamIssueType;
  details?: string;
}) {
  const db = assertDb(await getDb());
  const result = await db.insert(streamReports).values({
    streamItemId: input.streamItemId ?? null,
    streamTitle: input.streamTitle?.trim().slice(0, 255) || null,
    sourceType: input.sourceType,
    issueType: input.issueType,
    details: input.details?.trim().slice(0, 1000) || null,
  });
  const reportId = insertedId(result);
  void logAdminActivity({ actor: "viewer", action: "create", targetType: "stream_report", targetId: reportId || undefined, summary: `بلاغ جديد عن البث: ${input.issueType}` }).catch(() => {});
  return { id: reportId };
}

export async function listStreamReports(limit = 100) {
  const db = assertDb(await getDb());
  const safeLimit = Math.max(1, Math.min(Math.floor(limit), 200));
  return db.select().from(streamReports).orderBy(desc(streamReports.createdAt)).limit(safeLimit);
}

export async function updateStreamReportStatus(id: number, status: StreamReportStatus) {
  const db = assertDb(await getDb());
  await db.update(streamReports).set({ status }).where(eq(streamReports.id, id));
  void logAdminActivity({ actor: "admin", action: "update", targetType: "stream_report", targetId: id, summary: `تحديث حالة بلاغ البث إلى ${status}` }).catch(() => {});
  return { success: true as const };
}

/** Setting key storing whether the continuous playlist is currently playing. */
export const STREAM_PLAYLIST_ACTIVE_KEY = "cplus_stream_playlist_active";
/** Setting key storing the currently playing playlist item index (0-based). */
export const STREAM_PLAYLIST_INDEX_KEY = "cplus_stream_playlist_index";

/** Public: read the currently playing playlist index (defaults to 0 if unset). */
export async function getStreamPlaylistIndex(): Promise<number> {
  try {
    const settings = await getAllSettings();
    const raw = settings[STREAM_PLAYLIST_INDEX_KEY];
    const parsed = Number.parseInt((raw ?? "0").toString(), 10);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

/**
 * Admin: advance the playing playlist index by one step (circular).
 * Advances only when the playlist actually contains items, and guards against
 * an index beyond the list length in case items were deleted.
 */
export async function advanceStreamPlaylistIndex(): Promise<number> {
  const items = await listStreamPlaylistItems();
  const length = items.length;
  if (!length) return 0;
  const current = Math.max(0, Math.min(await getStreamPlaylistIndex(), length - 1));
  const next = (current + 1) % length;
  await setSetting(STREAM_PLAYLIST_INDEX_KEY, String(next));
  return next;
}

/**
 * Public: increment the view counter of a playlist item. No-op when the
 * item does not exist, so invalid ids cannot create spurious rows.
 */
export async function recordStreamPlaylistView(itemId: number): Promise<{ views: number }> {
  if (!Number.isFinite(itemId) || itemId < 1) return { views: 0 };
  try {
    const db = assertDb(await getDb());
    const rows = await db
      .select({ views: streamPlaylistItems.views })
      .from(streamPlaylistItems)
      .where(eq(streamPlaylistItems.id, itemId))
      .limit(1);
    if (!rows.length) return { views: 0 };
    const next = (rows[0].views ?? 0) + 1;
    await db.update(streamPlaylistItems).set({ views: next }).where(eq(streamPlaylistItems.id, itemId));
    return { views: next };
  } catch {
    return { views: 0 };
  }
}

/**
 * Public: move the playing playlist index by a signed step with circular
 * wrap-around (e.g. +1 = next, -1 = previous). No-op when the playlist is
 * empty and clamps to the current length when items were deleted.
 */
export async function moveStreamPlaylistIndex(step: number): Promise<number> {
  const items = await listStreamPlaylistItems();
  const length = items.length;
  if (!length) return 0;
  const current = Math.max(0, Math.min(await getStreamPlaylistIndex(), length - 1));
  const next = (((current + step) % length) + length) % length;
  await setSetting(STREAM_PLAYLIST_INDEX_KEY, String(next));
  return next;
}

/** Public: is the continuous playlist toggled ON by the channel owner. */
export async function isStreamPlaylistActive(): Promise<boolean> {
  try {
    const settings = await getAllSettings();
    return (settings[STREAM_PLAYLIST_ACTIVE_KEY] ?? "0").toString() === "1";
  } catch {
    return false;
  }
}

/** Admin: toggle the continuous playlist playback state. */
export async function setStreamPlaylistActive(active: boolean) {
  if (active) {
    const validation = await validateStreamPlaylistItems();
    if (!validation.ok) {
      const firstFailure = validation.failures[0];
      const suffix = firstFailure ? ` (${firstFailure.title}: ${firstFailure.result.message})` : "";
      throw new Error(`لا يمكن تفعيل قائمة البث: يوجد رابط غير صالح${suffix}`);
    }
  }
  await setSetting(STREAM_PLAYLIST_ACTIVE_KEY, active ? "1" : "0");
  if (active) {
    // When the owner starts the playlist, clamp the stored index so an
    // admin-pressed "next stream" survives across activate/stop cycles.
    const items = await listStreamPlaylistItems();
    if (items.length) {
      const stored = await getStreamPlaylistIndex();
      if (stored >= items.length) {
        await setSetting(STREAM_PLAYLIST_INDEX_KEY, "0");
      }
    }
  }
}

export async function reorderStreamPlaylistItems(idOrder: number[]) {
  const uniqueIds = Array.from(new Set(idOrder));
  if (!uniqueIds.length) return;
  const db = assertDb(await getDb());
  const rows = await db.select({ id: streamPlaylistItems.id }).from(streamPlaylistItems).where(inArray(streamPlaylistItems.id, uniqueIds));
  const existingIds = new Set(rows.map(row => row.id));
  await Promise.all(uniqueIds.map((id, index) => (
    existingIds.has(id)
      ? db.update(streamPlaylistItems).set({ sortOrder: index }).where(eq(streamPlaylistItems.id, id))
      : Promise.resolve()
  )));
}

/**
 * Admin: reorder playlist items by view count descending (most-watched first).
 * Items with equal view counts fall back to the stable ascending-order basis
 * (sortOrder then createdAt) so the result stays deterministic.
 */
export async function reorderStreamPlaylistByViews(): Promise<{ reordered: number }> {
  const db = assertDb(await getDb());
  const rows = await db
    .select({ id: streamPlaylistItems.id, views: streamPlaylistItems.views, sortOrder: streamPlaylistItems.sortOrder, createdAt: streamPlaylistItems.createdAt })
    .from(streamPlaylistItems)
    .orderBy(desc(streamPlaylistItems.views), asc(streamPlaylistItems.sortOrder), desc(streamPlaylistItems.createdAt));
  if (rows.length <= 1) return { reordered: rows.length };
  await Promise.all(rows.map((row, index) => db.update(streamPlaylistItems).set({ sortOrder: index }).where(eq(streamPlaylistItems.id, row.id))));
  // Clamp the playing index to the list so the current item still exists.
  const stored = await getStreamPlaylistIndex();
  if (stored >= rows.length) await setSetting(STREAM_PLAYLIST_INDEX_KEY, "0");
  void logAdminActivity({ actor: "admin", action: "update", targetType: "stream", summary: "ترتيب قائمة البث تلقائيًا حسب المشاهدات" }).catch(() => {});
  return { reordered: rows.length };
}

/** Public: total views across all playlist items (for analytics cards). */
export async function getStreamPlaylistTotalViews(): Promise<{ totalViews: number; items: number }> {
  try {
    const db = assertDb(await getDb());
    const rows = await db.select({ count: sql<number>`COUNT(*)`, total: sql<number>`COALESCE(SUM(${streamPlaylistItems.views}), 0)` }).from(streamPlaylistItems);
    const r = rows[0] ?? { count: 0, total: 0 };
    return { totalViews: Number(r.total) || 0, items: Number(r.count) || 0 };
  } catch {
    return { totalViews: 0, items: 0 };
  }
}

/**
 * Compact, secret-free health summary for the admin control room.  It reports
 * only signals the application can actually observe instead of pretending to
 * probe third-party platforms from the browser.
 */
export async function getOperationsOverview() {
  const db = assertDb(await getDb());
  const [settings, instagramRows, pushCountRows, reminderCountRows, pendingTelegramRows] = await Promise.all([
    getAllSettings(),
    db.select().from(instagramPublishLog).orderBy(desc(instagramPublishLog.createdAt)).limit(10),
    db.select({ count: sql<number>`COUNT(*)` }).from(pushSubscriptions),
    db.select({ count: sql<number>`COUNT(*)` }).from(streamReminders),
    db.select({ count: sql<number>`COUNT(*)` }).from(contactSubmissions).where(eq(contactSubmissions.telegramSent, 0)),
  ]);

  type SavedLiveStream = { isLive?: boolean; youtubeUrl?: string; title?: string };
  let savedLive: SavedLiveStream | null = null;
  try {
    const raw = settings.cplus_live_stream;
    savedLive = raw ? (JSON.parse(raw) as SavedLiveStream) : null;
  } catch {
    savedLive = null;
  }

  const streamUrl = savedLive?.youtubeUrl?.trim() ?? "";
  const streamUrlValid = /^https:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(streamUrl);
  const recentInstagramFailures = instagramRows.filter(row => /fail|error/i.test(row.status)).length;
  const latestInstagram = instagramRows[0] ?? null;

  return {
    checkedAt: Date.now(),
    stream: {
      configured: Boolean(savedLive),
      isLive: Boolean(savedLive?.isLive),
      title: savedLive?.title?.trim() || null,
      urlValid: streamUrlValid,
      nextStreamAt: settings.cplus_next_stream_at ? Number(settings.cplus_next_stream_at) : null,
    },
    notifications: {
      pushSubscribers: Number(pushCountRows[0]?.count ?? 0),
      streamReminders: Number(reminderCountRows[0]?.count ?? 0),
      pendingTelegramSubmissions: Number(pendingTelegramRows[0]?.count ?? 0),
    },
    instagram: {
      latestStatus: latestInstagram?.status ?? "لا توجد محاولات بعد",
      latestAt: latestInstagram?.createdAt ?? null,
      recentFailures: recentInstagramFailures,
    },
  } as const;
}

export type SiteEventType =
  | "open_live"
  | "open_news"
  | "open_program"
  | "share_content"
  | "welcome_follow_youtube"
  | "welcome_follow_instagram"
  | "welcome_follow_facebook"
  | "welcome_follow_tiktok"
  | "welcome_follow_click";

/**
 * Stores one coarse, anonymous product signal. The browser supplies neither
 * identity nor free-form content, so the metric cannot be used for profiling.
 */
export async function recordSiteEvent(eventType: SiteEventType) {
  const db = assertDb(await getDb());
  await db.insert(siteEvents).values({ eventType });
}

/** Seven-day aggregate exposed only through the protected admin dashboard. */
export async function getConversionMetrics() {
  const db = assertDb(await getDb());
  const rows = await db
    .select({ eventType: siteEvents.eventType, count: sql<number>`COUNT(*)` })
    .from(siteEvents)
    .where(sql`${siteEvents.createdAt} >= CAST(strftime('%s','now','-7 days') AS INTEGER)`)
    .groupBy(siteEvents.eventType);

  const metrics: Record<SiteEventType, number> = {
    open_live: 0,
    open_news: 0,
    open_program: 0,
    share_content: 0,
    welcome_follow_youtube: 0,
    welcome_follow_instagram: 0,
    welcome_follow_facebook: 0,
    welcome_follow_tiktok: 0,
    welcome_follow_click: 0,
  };
  for (const row of rows) metrics[row.eventType] = Number(row.count ?? 0);
  metrics.welcome_follow_click = (metrics.welcome_follow_youtube ?? 0) + (metrics.welcome_follow_instagram ?? 0) + (metrics.welcome_follow_facebook ?? 0) + (metrics.welcome_follow_tiktok ?? 0);
  return { periodDays: 7, metrics } as const;
}

/**
 * Six-month operational view for the protected admin analytics dashboard.
 * The result remains anonymous and aggregate-only: visits, coarse conversion
 * signals, and comment counts are grouped by calendar month with no visitor
 * identities or per-person trails returned to the client.
 */
export async function getMonthlyAnalytics() {
  const db = assertDb(await getDb());
  const now = new Date();
  const firstOfCurrentMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const periodStart = new Date(Date.UTC(firstOfCurrentMonth.getUTCFullYear(), firstOfCurrentMonth.getUTCMonth() - 5, 1));
  const periodStartMs = periodStart.getTime();
  const monthKeys = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(firstOfCurrentMonth.getUTCFullYear(), firstOfCurrentMonth.getUTCMonth() - (5 - index), 1));
    return date.toISOString().slice(0, 7);
  });

  const [visitorRows, eventRows, liveCommentRows, newsCommentRows] = await Promise.all([
    db
      .select({ month: sql<string>`strftime('%Y-%m', ${visitors.createdAt}, 'unixepoch')`, count: sql<number>`COUNT(*)` })
      .from(visitors)
      .where(sql`${visitors.createdAt} >= ${periodStart}`)
      .groupBy(sql`strftime('%Y-%m', ${visitors.createdAt}, 'unixepoch')`),
    db
      .select({
        month: sql<string>`strftime('%Y-%m', ${siteEvents.createdAt}, 'unixepoch')`,
        eventType: siteEvents.eventType,
        count: sql<number>`COUNT(*)`,
      })
      .from(siteEvents)
      .where(sql`${siteEvents.createdAt} >= ${periodStart}`)
      .groupBy(sql`strftime('%Y-%m', ${siteEvents.createdAt}, 'unixepoch')`, siteEvents.eventType),
    db
      .select({ month: sql<string>`strftime('%Y-%m', ${comments.createdAt}, 'unixepoch')`, count: sql<number>`COUNT(*)` })
      .from(comments)
      .where(sql`${comments.createdAt} >= ${periodStart}`)
      .groupBy(sql`strftime('%Y-%m', ${comments.createdAt}, 'unixepoch')`),
    db
      .select({ month: sql<string>`strftime('%Y-%m', ${newsComments.createdAt} / 1000, 'unixepoch')`, count: sql<number>`COUNT(*)` })
      .from(newsComments)
      .where(sql`${newsComments.createdAt} >= ${periodStartMs}`)
      .groupBy(sql`strftime('%Y-%m', ${newsComments.createdAt} / 1000, 'unixepoch')`),
  ]);

  type MonthlyRow = {
    month: string;
    label: string;
    visits: number;
    conversions: number;
    interactions: number;
    comments: number;
    openLive: number;
    openNews: number;
    openProgram: number;
    shares: number;
  };

  const rows = new Map<string, MonthlyRow>();
  const monthLabel = new Intl.DateTimeFormat("ar-IQ", { month: "short", year: "numeric", timeZone: "UTC" });
  for (const month of monthKeys) {
    rows.set(month, {
      month,
      label: monthLabel.format(new Date(`${month}-01T00:00:00Z`)),
      visits: 0,
      conversions: 0,
      interactions: 0,
      comments: 0,
      openLive: 0,
      openNews: 0,
      openProgram: 0,
      shares: 0,
    });
  }

  for (const row of visitorRows) rows.get(String(row.month))!.visits = Number(row.count ?? 0);
  for (const row of liveCommentRows) rows.get(String(row.month))!.comments += Number(row.count ?? 0);
  for (const row of newsCommentRows) rows.get(String(row.month))!.comments += Number(row.count ?? 0);
  for (const row of eventRows) {
    const month = rows.get(String(row.month));
    if (!month) continue;
    const count = Number(row.count ?? 0);
    month.conversions += count;
    if (row.eventType === "open_live") month.openLive = count;
    if (row.eventType === "open_news") month.openNews = count;
    if (row.eventType === "open_program") month.openProgram = count;
    if (row.eventType === "share_content") month.shares = count;
  }

  const months = Array.from(rows.values()).map((month) => ({
    ...month,
    interactions: month.comments + month.shares,
  }));
  const totals = months.reduce(
    (summary, month) => ({
      visits: summary.visits + month.visits,
      conversions: summary.conversions + month.conversions,
      interactions: summary.interactions + month.interactions,
      comments: summary.comments + month.comments,
      shares: summary.shares + month.shares,
    }),
    { visits: 0, conversions: 0, interactions: 0, comments: 0, shares: 0 },
  );

  return { periodMonths: 6, months, totals } as const;
}

export async function setSetting(key: string, value: string | null) {
  const db = assertDb(await getDb());
  await db
    .insert(channelSettings)
    .values({ settingKey: key, settingValue: value })
    .onConflictDoUpdate({ target: channelSettings.settingKey, set: { settingValue: value } });
}

// ============ Videos ============

export async function listVideos() {
  const db = assertDb(await getDb());
  return db.select().from(videos).orderBy(videos.sortOrder, desc(videos.createdAt));
}

export async function createVideo(v: {
  youtubeUrl: string;
  youtubeId: string;
  title: string;
  description?: string | null;
  category?: string;
}) {
  const db = assertDb(await getDb());
  const max = await db.select({ m: sql<number>`COALESCE(MAX(${videos.sortOrder}), 0)` }).from(videos);
  const nextOrder = Number(max[0]?.m ?? 0) + 1;
  await db.insert(videos).values({ ...v, sortOrder: nextOrder });
  void logAdminActivity({ actor: "admin", action: "create", targetType: "video", summary: `إضافة فيديو: ${v.title.slice(0, 80)}` }).catch(() => {});
}

export async function updateVideo(
  id: number,
  v: {
    youtubeUrl?: string;
    youtubeId?: string;
    title?: string;
    description?: string | null;
    category?: string;
  },
) {
  const db = assertDb(await getDb());
  await db.update(videos).set(v).where(eq(videos.id, id));
  void logAdminActivity({ actor: "admin", action: "update", targetType: "video", targetId: id, summary: `تعديل فيديو: ${(v.title ?? String(id)).slice(0, 80)}` }).catch(() => {});
}

export async function deleteVideo(id: number) {
  const db = assertDb(await getDb());
  const rows = await db.select({ title: videos.title }).from(videos).where(eq(videos.id, id)).limit(1);
  await db.delete(videos).where(eq(videos.id, id));
  void logAdminActivity({ actor: "admin", action: "delete", targetType: "video", targetId: id, summary: `حذف فيديو: ${(rows[0]?.title ?? String(id)).slice(0, 80)}` }).catch(() => {});
}

export async function reorderVideos(idOrder: number[]) {
  const db = assertDb(await getDb());
  const ids = await db
    .select({ id: videos.id })
    .from(videos)
    .where(inArray(videos.id, idOrder));
  const idSet = new Set(ids.map(x => x.id));
  await Promise.all(
    idOrder.map((id, idx) => (idSet.has(id) ? db.update(videos).set({ sortOrder: idx }).where(eq(videos.id, id)) : Promise.resolve())),
  );
}

// ============ Reels (TikTok / Instagram / YouTube short-form) ============

export async function listReels(platform?: "youtube" | "tiktok" | "instagram") {
  const db = assertDb(await getDb());
  const base = db.select().from(reels);
  if (platform) {
    return base.where(eq(reels.platform, platform)).orderBy(asc(reels.sortOrder), desc(reels.createdAt));
  }
  return base.orderBy(asc(reels.sortOrder), desc(reels.createdAt));
}

export async function resetReelClickCount(id: number) {
  const db = assertDb(await getDb());
  await db.update(reels).set({ clickCount: 0 }).where(eq(reels.id, id));
  return { success: true as const };
}

export async function reorderReels(ids: number[]) {
  const db = assertDb(await getDb());
  await Promise.all(
    ids.map((id, index) => db.update(reels).set({ sortOrder: index }).where(eq(reels.id, id)))
  );
  return { success: true as const };
}

export async function incrementReelClick(id: number) {
  const db = assertDb(await getDb());
  await db.update(reels).set({ clickCount: sql`${reels.clickCount} + 1` }).where(eq(reels.id, id));
  return { success: true as const };
}

export async function createReel(r: { url: string; title: string; description?: string | null; platform?: string }) {
  const db = assertDb(await getDb());
  const [inserted] = await db
    .insert(reels)
    .values({ url: r.url, title: r.title, description: r.description ?? null, platform: r.platform ?? detectReelPlatform(r.url) })
    .returning({ id: reels.id });
  void logAdminActivity({ actor: "admin", action: "create", targetType: "reel", summary: `إضافة ريلز: ${r.title.slice(0, 80)}` }).catch(() => {});
  return { success: true as const, id: inserted.id };
}

export async function updateReel(id: number, r: { url?: string; title?: string; description?: string | null; platform?: string }) {
  const db = assertDb(await getDb());
  const set: Record<string, unknown> = {};
  if (r.url !== undefined) {
    set.url = r.url;
    set.platform = r.platform ?? detectReelPlatform(r.url);
  } else if (r.platform !== undefined) {
    set.platform = r.platform;
  }
  if (r.title !== undefined) set.title = r.title;
  if (r.description !== undefined) set.description = r.description;
  await db.update(reels).set(set).where(eq(reels.id, id));
  void logAdminActivity({ actor: "admin", action: "update", targetType: "reel", targetId: id, summary: `تعديل ريلز: ${(r.title ?? String(id)).slice(0, 80)}` }).catch(() => {});
  return { success: true as const };
}

export async function deleteReel(id: number) {
  const db = assertDb(await getDb());
  const rows = await db.select({ title: reels.title }).from(reels).where(eq(reels.id, id)).limit(1);
  await db.delete(reels).where(eq(reels.id, id));
  void logAdminActivity({ actor: "admin", action: "delete", targetType: "reel", targetId: id, summary: `حذف ريلز: ${(rows[0]?.title ?? String(id)).slice(0, 80)}` }).catch(() => {});
  return { success: true as const };
}

// ============ News ============

export async function listNews() {
  const db = assertDb(await getDb());
  // News with no schedule (NULL) show immediately; scheduled news are hidden until their time arrives.
  return db
    .select()
    .from(news)
    .where(or(isNull(news.scheduledPublishAt), lt(news.scheduledPublishAt, Date.now())))
    .orderBy(desc(news.createdAt));
}

export type NewsCollectionKind = "topic" | "province" | "event";

export type NewsCollectionResult = {
  kind: NewsCollectionKind;
  value: string;
  title: string;
  description: string;
  items: Awaited<ReturnType<typeof listNews>>;
};

/** Public, bounded aggregation used by the topic/province/event landing pages. */
export async function getNewsCollection(kind: NewsCollectionKind, rawValue: string, limit = 24): Promise<NewsCollectionResult> {
  const db = assertDb(await getDb());
  const value = rawValue.trim().replace(/[\\u0000-\\u001F\\u007F]/g, "").slice(0, 128);
  if (!value) throw new Error("التصنيف غير صالح");
  const field = kind === "topic" ? news.topic : kind === "province" ? news.province : news.event;
  const rows = await db
    .select()
    .from(news)
    .where(and(eq(field, value), or(isNull(news.scheduledPublishAt), lt(news.scheduledPublishAt, Date.now()))))
    .orderBy(desc(news.createdAt))
    .limit(Math.max(1, Math.min(Math.floor(limit), 48)));
  const labels: Record<NewsCollectionKind, string> = { topic: "موضوع", province: "محافظة", event: "حدث" };
  const label = labels[kind];
  return {
    kind,
    value,
    title: `${label}: ${value} — قناة سي بلس الفضائية`,
    description: `تغطية وأخبار ${label} «${value}» من قناة سي بلس الفضائية، مرتبة من الأحدث إلى الأقدم.`,
    items: rows,
  };
}

/** Non-sensitive discovery data for navigation chips and sitemap-like internal links. */
export async function listNewsTaxonomy(kind: NewsCollectionKind, limit = 30) {
  const db = assertDb(await getDb());
  const field = kind === "topic" ? news.topic : kind === "province" ? news.province : news.event;
  const rows = await db
    .select({ value: field })
    .from(news)
    .where(and(sql`${field} IS NOT NULL`, or(isNull(news.scheduledPublishAt), lt(news.scheduledPublishAt, Date.now()))))
    .groupBy(field)
    .orderBy(asc(field))
    .limit(Math.max(1, Math.min(Math.floor(limit), 100)));
  return rows.map((row) => row.value).filter((value): value is string => Boolean(value?.trim()));
}

/** Admin-only list including news that is scheduled for future publishing. */
export async function listNewsAdmin() {
  const db = assertDb(await getDb());
  return db.select().from(news).orderBy(desc(news.createdAt));
}

/** Mark future-scheduled news as published once their time arrives (returns ids). */
export async function publishScheduledNews() {
  const db = assertDb(await getDb());
  const rows = await db.select({ id: news.id }).from(news).where(lt(news.scheduledPublishAt, Date.now()));
  const ids = rows.map((r) => r.id);
  if (!ids.length) return ids;
  for (const id of ids) {
    await db.update(news).set({ scheduledPublishAt: null, updatedAt: new Date() }).where(eq(news.id, id));
    await logAdminActivity({
      actor: "system",
      action: "publish",
      targetType: "news",
      targetId: id,
      summary: "نشر تلقائي لخبر مُجدول سابقاً",
    }).catch(() => {});
  }
  return ids;
}

export type NewsMediaItem = { url: string; caption?: string };
export type InfographicFact = { label: string; value: string };

export async function createNews(n: { title: string; description?: string | null; imageUrl?: string | null; fullContent?: string | null; mediaItems?: NewsMediaItem[]; category?: string; topic?: string | null; province?: string | null; event?: string | null; contentType?: "خبر" | "عاجل" | "تحديث" | "تقرير" | "مقابلة"; isInfographic?: boolean; infographicLead?: string | null; infographicFacts?: InfographicFact[]; scheduledPublishAt?: number | null }) {
  const db = assertDb(await getDb());
  const { mediaItems, infographicFacts, scheduledPublishAt, ...fields } = n;
  const at = normalizeScheduledAt(scheduledPublishAt);
  const insertResult = await db.insert(news).values({
    ...fields,
    mediaItemsJson: mediaItems?.length ? JSON.stringify(mediaItems) : null,
    infographicFactsJson: infographicFacts?.length ? JSON.stringify(infographicFacts) : null,
    contentType: n.contentType ?? "خبر",
    isInfographic: n.isInfographic ?? false,
    scheduledPublishAt: at,
  });
  const newNewsId = insertedId(insertResult);
  void logAdminActivity({
    actor: "admin",
    action: "create",
    targetType: "news",
    summary: `إضافة خبر: ${n.title.slice(0, 80)}${at ? " (مجدول للنشر)" : ""}`,
  }).catch(() => {});
  return newNewsId;
}

export async function updateNews(id: number, n: { title?: string; description?: string | null; imageUrl?: string | null; fullContent?: string | null; mediaItems?: NewsMediaItem[]; category?: string; topic?: string | null; province?: string | null; event?: string | null; contentType?: "خبر" | "عاجل" | "تحديث" | "تقرير" | "مقابلة"; isInfographic?: boolean; infographicLead?: string | null; infographicFacts?: InfographicFact[]; scheduledPublishAt?: number | null }) {
  const db = assertDb(await getDb());
  const { mediaItems, infographicFacts, scheduledPublishAt, ...fields } = n;
  const at = normalizeScheduledAt(scheduledPublishAt);
  await db.update(news).set({
    ...fields,
    ...(mediaItems !== undefined ? { mediaItemsJson: mediaItems.length ? JSON.stringify(mediaItems) : null } : {}),
    ...(infographicFacts !== undefined ? { infographicFactsJson: infographicFacts.length ? JSON.stringify(infographicFacts) : null } : {}),
    ...(at !== undefined ? { scheduledPublishAt: at } : {}),
    updatedAt: new Date(),
  }).where(eq(news.id, id));
  const row = await getNewsById(id);
  void logAdminActivity({
    actor: "admin",
    action: "update",
    targetType: "news",
    targetId: id,
    summary: `تعديل خبر: ${row?.title?.slice(0, 80) ?? String(id)}${at !== undefined ? (at ? " (أُعيد جدولة النشر)" : " (أُلغي الجدول)") : ""}`,
  }).catch(() => {});
}

/** Reject a scheduled time in the past; treat <10s from now as immediate. */
function normalizeScheduledAt(scheduledPublishAt?: number | null): number | null {
  if (scheduledPublishAt === null || scheduledPublishAt === undefined) return undefined as never;
  if (!Number.isFinite(scheduledPublishAt)) return null;
  const now = Date.now();
  if (scheduledPublishAt <= now + 10_000) return null;
  return scheduledPublishAt;
}

export async function deleteNews(id: number) {
  const db = assertDb(await getDb());
  const row = await getNewsById(id);
  await db.delete(news).where(eq(news.id, id));
  void logAdminActivity({
    actor: "admin",
    action: "delete",
    targetType: "news",
    targetId: id,
    summary: `حذف خبر: ${row?.title?.slice(0, 80) ?? String(id)}`,
  }).catch(() => {});
}

// ============ Admin Activity Log ============

export function logAdminActivity(...args: Parameters<typeof logAdminActivityImpl>): ReturnType<typeof logAdminActivityImpl> {
  return keepAlive(logAdminActivityImpl(...args)) as ReturnType<typeof logAdminActivityImpl>;
}

async function logAdminActivityImpl(entry: { actor: string; action: string; targetType: string; targetId?: number; summary: string }) {
  const db = assertDb(await getDb());
  await db.insert(adminActivityLog).values({
    actor: entry.actor.slice(0, 64),
    action: entry.action.slice(0, 32),
    targetType: entry.targetType.slice(0, 32),
    targetId: entry.targetId ?? null,
    summary: entry.summary.slice(0, 512),
  });
}

export async function listAdminActivities(limit = 200) {
  const db = assertDb(await getDb());
  return db.select().from(adminActivityLog).orderBy(desc(adminActivityLog.createdAt)).limit(Math.min(limit, 500));
}

// ============ Global search (admin panel) ============

export type GlobalSearchItem = {
  type: "news" | "program" | "reel";
  id: number;
  title: string;
  snippet: string;
  category: string;
  createdAt: string;
  extra?: string;
};

/** Global search across news, programs and reels for the admin panel. */
export async function searchContent(query: string): Promise<GlobalSearchItem[]> {
  const db = assertDb(await getDb());
  const q = query.trim();
  if (!q) return [];
  const pattern = `%${q}%`;
  const [newsRows, programRows, reelRows] = await Promise.all([
    db.select().from(news).where(or(like(news.title, pattern), like(news.description ?? news.title, pattern), like(news.fullContent ?? news.title, pattern))).orderBy(desc(news.createdAt)).limit(50),
    db.select().from(programs).where(or(like(programs.title, pattern), like(programs.description ?? programs.title, pattern))).orderBy(desc(programs.createdAt)).limit(50),
    db.select().from(reels).where(or(like(reels.title, pattern), like(reels.description ?? reels.title, pattern))).orderBy(desc(reels.createdAt)).limit(50),
  ]);
  const results: GlobalSearchItem[] = [
    ...newsRows.map((n) => ({
      type: "news" as const,
      id: n.id,
      title: n.title,
      snippet: (n.description ?? "").slice(0, 120),
      category: n.category ?? "أخبار",
      createdAt: n.createdAt.toISOString(),
    })),
    ...programRows.map((p) => ({
      type: "program" as const,
      id: p.id,
      title: p.title,
      snippet: (p.description ?? "").slice(0, 120),
      category: "البرامج",
      createdAt: p.createdAt.toISOString(),
    })),
    ...reelRows.map((r) => ({
      type: "reel" as const,
      id: r.id,
      title: r.title,
      snippet: (r.description ?? "").slice(0, 120),
      category: r.platform ?? "unknown",
      createdAt: r.createdAt.toISOString(),
      extra: r.url,
    })),
  ];
  return results;
}

// ============ News Templates (custom, saved by admins) ============

export async function listNewsTemplates() {
  const db = assertDb(await getDb());
  return db.select().from(newsTemplates).orderBy(desc(newsTemplates.createdAt));
}

export async function createNewsTemplate(t: { name: string; title: string; description?: string | null; imageUrl?: string | null; category?: string; contentType?: "خبر" | "عاجل" | "تحديث" | "تقرير" | "مقابلة"; isInfographic?: boolean; infographicLead?: string | null; infographicFacts?: InfographicFact[] }) {
  const db = assertDb(await getDb());
  const result = await db.insert(newsTemplates).values({
    name: t.name.slice(0, 128),
    title: t.title.slice(0, 255),
    description: t.description ?? null,
    imageUrl: t.imageUrl ?? null,
    category: t.category ?? "أخبار",
    contentType: t.contentType ?? "خبر",
    isInfographic: t.isInfographic ?? false,
    infographicLead: t.infographicLead ?? null,
    infographicFactsJson: t.infographicFacts ? JSON.stringify(t.infographicFacts) : null,
  });
  const insertId = insertedId(result);
  void logAdminActivity({ actor: "admin", action: "create", targetType: "news_template", targetId: insertId ?? 0, summary: `قالب أخبار مخصص: ${t.name}` }).catch(() => {});
  return { insertId: insertId ?? 0 };
}

export async function removeNewsTemplate(id: number) {
  const db = assertDb(await getDb());
  const existing = await db.select().from(newsTemplates).where(eq(newsTemplates.id, id)).limit(1);
  await db.delete(newsTemplates).where(eq(newsTemplates.id, id));
  void logAdminActivity({ actor: "admin", action: "delete", targetType: "news_template", targetId: id, summary: `حذف قالب أخبار مخصص: ${existing[0]?.name ?? String(id)}` }).catch(() => {});
}

export async function getNewsById(id: number) {
  const db = assertDb(await getDb());
  const rows = await db.select().from(news).where(eq(news.id, id)).limit(1);
  return rows[0] ?? null;
}

// ============ Breaking News ============

export async function listBreakingNews() {
  const db = assertDb(await getDb());
  return db.select().from(breakingNews).where(eq(breakingNews.isActive, "yes")).orderBy(breakingNews.sortKey, desc(breakingNews.createdAt));
}

/** Admin-only: returns ALL items (active + paused) so toggling a news item "off"
 * does not make it silently disappear from the admin list after a reload. */
export async function listBreakingNewsAll() {
  const db = assertDb(await getDb());
  return db.select().from(breakingNews).orderBy(breakingNews.sortKey, desc(breakingNews.createdAt));
}

export async function upsertBreakingNews(items: { headline: string; imageUrl?: string | null; newsUrl?: string | null; isActive?: "yes" | "no" }[]) {
  const db = assertDb(await getDb());
  // clear all
  await db.delete(breakingNews);
  if (items.length === 0) return;
  await db.insert(breakingNews).values(
    items.map((it, idx) => ({
      headline: it.headline,
      imageUrl: it.imageUrl ?? null,
      newsUrl: it.newsUrl ?? null,
      isActive: it.isActive ?? "yes",
      sortKey: idx,
    })),
  );
}

// ============ Instagram auto-publish log ============

export async function insertInstagramPublishLog(entry: {
  headline: string;
  status: string;
  message?: string | null;
}) {
  const db = assertDb(await getDb());
  await db.insert(instagramPublishLog).values(entry);
}

export async function listInstagramPublishLog(limit = 20) {
  const db = assertDb(await getDb());
  return db.select().from(instagramPublishLog).orderBy(desc(instagramPublishLog.createdAt)).limit(limit);
}

// ============ News image upload (S3) ============
import { storagePut } from "./storage";

export function detectImageType(buf: Buffer): { ext: string; mimeType: string } | null {
  // Real magic-bytes validation (not relying on client-supplied mimeType)
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: "png", mimeType: "image/png" };
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: "jpg", mimeType: "image/jpeg" };
  }
  if (buf.length >= 12 && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) {
    return { ext: "webp", mimeType: "image/webp" };
  }
  if (buf.length >= 6 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38 && (buf[4] === 0x37 || buf[4] === 0x39) && buf[5] === 0x61) {
    return { ext: "gif", mimeType: "image/gif" };
  }
  return null;
}

export async function uploadNewsImage(base64Data: string, mimeType: string): Promise<{ url: string }> {
  // base64Data: data URI prefix stripped already, or full data URI — strip it if present
  const raw = base64Data.includes(",") ? base64Data.split(",")[1] : base64Data;
  const buf = Buffer.from(raw, "base64");
  // validate image (reasonable size: max 4MB) + real magic-bytes MIME validation
  if (buf.length === 0 || buf.length > 4 * 1024 * 1024) {
    throw new Error("حجم الصورة غير صالح (الحد الأقصى 4 ميغابايت)");
  }
  const img = detectImageType(buf);
  if (!img) throw new Error("صيغة الملف غير صالحة، يجب أن تكون صورة (PNG/JPEG/WebP/GIF)");
  const ext = img.ext;
  const fileName = `news-${Date.now()}.${ext}`;
  const { url } = await storagePut(`news-images/${fileName}`, buf, img.mimeType);
  return { url };
}

/** Public upload for tip/news attachments (viewer-submitted media). */
export async function uploadTipAttachment(base64Data: string, mimeType: string, originalName?: string): Promise<{ url: string }> {
  const raw = base64Data.includes(",") ? base64Data.split(",")[1] : base64Data;
  const buf = Buffer.from(raw, "base64");
  if (buf.length === 0 || buf.length > 8 * 1024 * 1024) {
    throw new Error("حجم الملف غير صالح (الحد الأقصى 8 ميغابايت)");
  }
  let ext: string;
  if (mimeType.includes("pdf")) ext = "pdf";
  else if (mimeType.includes("mp4")) ext = "mp4";
  else {
    const img = detectImageType(buf);
    if (!img) throw new Error("صيغة الملف غير صالحة، يجب أن تكون صورة أو PDF أو فيديو");
    ext = img.ext;
  }
  const safeName = (originalName || "file").replace(/[^\w\-. ]/g, "_").slice(0, 80);
  const fileName = `tip-${Date.now()}-${safeName}.${ext}`;
  const { url } = await storagePut(`tip-attachments/${fileName}`, buf, mimeType);
  return { url };
}

// ============ Admin Password ============

export const ADMIN_PASSWORD_SETTING_KEY = "cplus_admin_password_hash";
export const ADMIN_USERNAME_SETTING_KEY = "cplus_admin_username";

/** Deterministic SHA-256 hash so verification can recompute it without a stored salt. */
export function hashPasswordSync(password: string): string {
  return createHash("sha256").update(`cplus-admin-pw:${password}`).digest("hex");
}

/** تشفير كلمة مرور الإدارة: PBKDF2-SHA256 عبر WebCrypto (server/passwords.ts). */
export async function hashPasswordV2(password: string): Promise<string> {
  return hashPasswordPbkdf2(password);
}

/** يتحقق من كلمة مرور الإدارة المخزّنة. */
export async function verifyPasswordV2(password: string, stored: string): Promise<boolean> {
  return verifyPasswordPbkdf2(password, stored);
}

/** Pure helper that resolves the admin username from a settings map. */
export function getAdminUsernameFromSettings(settings: Record<string, string | null | undefined>): string {
  const stored = (settings[ADMIN_USERNAME_SETTING_KEY] ?? "cplus").toString().trim();
  return stored.length >= 3 ? stored : "cplus";
}

export async function getAdminUsername(): Promise<string> {
  return getAdminUsernameFromSettings(await getAllSettings());
}
export async function changeAdminUsername(newUsername: string): Promise<string> {
  const name = newUsername.trim().slice(0, 32);
  if (name.length < 3) {
    throw new Error("اسم المستخدم يجب أن يكون 3 أحرف على الأقل");
  }
  if (!isValidAdminUsername(name)) {
    throw new Error("اسم المستخدم يجب أن يحتوي على أحرف وأرقام وشرطات فقط");
  }
  await setSetting(ADMIN_USERNAME_SETTING_KEY, name);
  return name;
}
/** Pure, testable username validation without DB access. */
export function isValidAdminUsername(name: string): boolean {
  if (name.length < 3 || name.length > 32) return false;
  return /^[A-Za-z0-9_\u0600-\u06FF\-]+$/.test(name);
}
export async function getStoredPasswordHash(): Promise<string | null> {
  const settings = await getAllSettings();
  return settings[ADMIN_PASSWORD_SETTING_KEY] ?? null;
}
export async function changeAdminPassword(newPassword: string) {
  const hash = await hashPasswordV2(newPassword);
  await setSetting(ADMIN_PASSWORD_SETTING_KEY, hash);
}
/**
 * Verifies credentials against the stored username and password hash. Falls back
 * to the original hardcoded credentials if no password has been stored yet
 * (first-time login).
 */
export async function verifyAdminCredentialsDb(username: string, password: string): Promise<boolean> {
  const storedUsername = await getAdminUsername();
  if (username.trim() !== storedUsername) return false;
  const storedHash = await getStoredPasswordHash();
  if (storedHash) return verifyPasswordV2(password, storedHash);
  // أول دخول فقط: كلمة المرور الأولية من سرّ ADMIN_BOOTSTRAP_PASSWORD (يجب تغييرها فوراً من لوحة الإدارة).
  const bootstrap = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? process.env.CPLUS_ADMIN_BOOTSTRAP_PASSWORD ?? "";
  if (bootstrap.length < 8) return false;
  return password === bootstrap;
}

// ============ Video Categories ============

export const CATEGORIES_SETTING_KEY = "cplus_video_categories";

export const DEFAULT_CATEGORIES = ["تغطيات", "حوارات", "تقارير", "أخبار", "منوعات"];

export async function listCategories(): Promise<string[]> {
  const settings = await getAllSettings();
  const raw = settings[CATEGORIES_SETTING_KEY];
  if (!raw) return DEFAULT_CATEGORIES;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((s) => typeof s === "string")) {
      return parsed as string[];
    }
  } catch {
    // corrupted value — reset to defaults
  }
  return DEFAULT_CATEGORIES;
}

export async function saveCategories(categories: string[]) {
  const cleaned = Array.from(
    new Set(
      categories
        .map((c) => c.trim())
        .filter((c) => c.length > 0 && c.length <= 40),
    ),
  );
  await setSetting(CATEGORIES_SETTING_KEY, JSON.stringify(cleaned));
}

// ============ Visitors counter ============

export async function recordVisit(visitorId: string) {
  const db = assertDb(await getDb());
  const today = new Date();
  const dayStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  // one row per visitor session per day — dedupe repeat hits
  const existing = await db
    .select({ id: visitors.id })
    .from(visitors)
    .where(and(eq(visitors.visitorId, visitorId), sql`${visitors.createdAt} >= ${dayStart}`))
    .limit(1);
  if (existing.length === 0) {
    await db.insert(visitors).values({ visitorId });
  }
  return { success: true } as const;
}

export async function getVisitorCount() {
  const db = assertDb(await getDb());
  const [row] = await db.select({ count: sql<number>`count(*)` }).from(visitors);
  return { total: Number(row?.count ?? 0) } as const;
}

export async function getVisitorOverview() {
  try {
    const db = assertDb(await getDb());
    const [totalRow] = await db.select({ count: sql<number>`count(*)` }).from(visitors);
    const today = new Date();
    const dayStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const [todayRow] = await db
      .select({ count: sql<number>`count(*)` })
      .from(visitors)
      .where(sql`${visitors.createdAt} >= ${dayStart}`);
    // visits per day for last 7 days (guarded fallback below)
    let byDay: { day: string; count: number }[] = [];
    try {
      byDay = await db
        .select({
          day: sql<string>`date(${visitors.createdAt}, 'unixepoch')`,
          count: sql<number>`count(*)`,
        })
        .from(visitors)
        .where(sql`${visitors.createdAt} >= CAST(strftime('%s','now','-7 days') AS INTEGER)`)
        .groupBy(sql`date(${visitors.createdAt}, 'unixepoch')`)
        .orderBy(sql`date(${visitors.createdAt}, 'unixepoch')`);
    } catch {
      // Fallback: fetch rows in last 7 days and aggregate in JS
      const rows = await db
        .select({ createdAt: visitors.createdAt })
        .from(visitors)
        .where(gte(visitors.createdAt, new Date(Date.now() - 7 * 24 * 3600 * 1000)));
      const map = new Map<string, number>();
      for (const r of rows) {
        const d = r.createdAt instanceof Date ? r.createdAt : new Date(r.createdAt as unknown as string);
        const key = d.toISOString().slice(0, 10);
        map.set(key, (map.get(key) ?? 0) + 1);
      }
      byDay = Array.from(map.entries()).map(([day, count]) => ({ day, count }));
    }
    return {
      total: Number(totalRow?.count ?? 0),
      today: Number(todayRow?.count ?? 0),
      byDay: byDay.map((r) => ({ day: String(r.day), count: Number(r.count) })),
    } as const;
  } catch {
    // Never crash the dashboard overview when visitors stats are unavailable
    return { total: 0, today: 0, byDay: [] } as const;
  }
}

// ============ Comments ============
export async function listComments() {
  const db = assertDb(await getDb());
  // Pinned comments always appear first, then newest first
  return db.select().from(comments).orderBy(desc(comments.pinned), desc(comments.createdAt)).limit(50);
}

/** Verifies that a local member id (registered via the site's simple sign-in) belongs to a member. */
export async function isRegisteredMember(memberId: string): Promise<boolean> {
  const db = assertDb(await getDb());
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.openId, `local_${memberId}`))
    .limit(1);
  return rows.length > 0;
}

/** Returns the stored member record for a local member id, or null if not registered. */
export async function getLocalMember(memberId: string) {
  const db = assertDb(await getDb());
  const rows = await db
    .select({ id: users.id, name: users.name, createdAt: users.createdAt })
    .from(users)
    .where(eq(users.openId, `local_${memberId}`))
    .limit(1);
  if (rows.length === 0) return null;
  return { name: rows[0].name ?? "مشترك", registeredAt: rows[0].createdAt?.getTime() ?? null } as const;
}

/** Updates the display name of a local member. */
export async function updateMemberName(memberId: string, name: string) {
  const db = assertDb(await getDb());
  await db.update(users).set({ name: name.trim().slice(0, 64) }).where(eq(users.openId, `local_${memberId}`));
  return { success: true } as const;
}

/**
 * Simple local member registration (no external accounts):
 * generates a member id, stores it in the users table so comments and push
 * subscriptions can be verified against a server-issued identity.
 */
export async function registerLocalMember(displayName: string) {
  const db = assertDb(await getDb());
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const memberId = btoa(String.fromCharCode.apply(null, Array.from(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "").slice(0, 22);
  const name = displayName || "مشترك";
  const openId = `local_${memberId}`;
  const insert = await db.insert(users).values({ openId, name, loginMethod: "local", role: "user" }).returning({ id: users.id });
  return { memberId, name, id: Number(insert[0].id) } as const;
}

export async function addComment(input: { author?: string; text: string; memberId?: string | null; authorPicture?: string | null }) {
  const db = assertDb(await getDb());
  await db.insert(comments).values({
    author: input.author?.trim().slice(0, 64) || null,
    text: input.text.trim().slice(0, 1000),
    googleSub: input.memberId ?? null,
    authorPicture: input.authorPicture ?? null,
  });
  return { success: true } as const;
}

export async function deleteComment(id: number) {
  const db = assertDb(await getDb());
  await db.delete(comments).where(eq(comments.id, id));
  return { success: true } as const;
}

/**
 * Owner edit/delete: a comment can be updated or deleted by its owner
 * (identified by the server-issued local memberId stored in googleSub).
 * Returns { success: false } when the comment does not belong to the member.
 */
export async function updateMemberComment(id: number, memberId: string, text: string) {
  const db = assertDb(await getDb());
  const rows = await db.select({ id: comments.id }).from(comments).where(and(eq(comments.id, id), eq(comments.googleSub, memberId))).limit(1);
  if (rows.length === 0) return { success: false } as const;
  await db.update(comments).set({ text: text.trim().slice(0, 1000) }).where(eq(comments.id, id));
  return { success: true } as const;
}

export async function deleteMemberComment(id: number, memberId: string) {
  const db = assertDb(await getDb());
  const rows = await db.select({ id: comments.id }).from(comments).where(and(eq(comments.id, id), eq(comments.googleSub, memberId))).limit(1);
  if (rows.length === 0) return { success: false } as const;
  await db.delete(comments).where(eq(comments.id, id));
  return { success: true } as const;
}

export async function moderateComment(
  id: number,
  opts: { replyText?: string | null; pinned?: 0 | 1 },
) {
  const db = assertDb(await getDb());
  await db
    .update(comments)
    .set({
      ...(opts.replyText !== undefined ? { replyText: opts.replyText } : {}),
      ...(opts.pinned !== undefined ? { pinned: opts.pinned } : {}),
    })
    .where(eq(comments.id, id));
  return { success: true } as const;
}

// ============ TV Programs & Episodes ============

export async function listPrograms() {
  const db = assertDb(await getDb());
  const progs = await db.select().from(programs).orderBy(programs.sortOrder, desc(programs.createdAt));
  const seasons = await db.select().from(programSeasons).orderBy(programSeasons.programId, programSeasons.sortOrder, desc(programSeasons.createdAt));
  const episodes = await db.select().from(programEpisodes).orderBy(desc(programEpisodes.createdAt));
  const byProgram = new Map<number, typeof episodes>();
  for (const ep of episodes) {
    const arr = byProgram.get(ep.programId) ?? [];
    arr.push(ep);
    byProgram.set(ep.programId, arr);
  }
  const entries: [string, (typeof episodes)[number][]][] = [];
  byProgram.forEach((eps, pid) => {
    entries.push([String(pid), eps.slice().sort((a, b) => b.sortOrder - a.sortOrder)]);
  });
  const seasonsByProgram = Object.fromEntries(
    progs.map((program) => {
      const programSeasonsList = seasons.filter((season) => season.programId === program.id);
      const programEpisodesList = byProgram.get(program.id) ?? [];
      const grouped: Array<{
        id: number | null;
        programId: number;
        title: string;
        sortOrder: number;
        createdAt: Date | null;
        episodes: typeof programEpisodesList;
      }> = programSeasonsList.map((season) => ({
        ...season,
        episodes: programEpisodesList.filter((episode) => episode.seasonId === season.id),
      }));
      const unassignedEpisodes = programEpisodesList.filter((episode) => episode.seasonId === null);
      if (unassignedEpisodes.length > 0) {
        grouped.push({
          id: null,
          programId: program.id,
          title: "حلقات سابقة",
          sortOrder: Number.MAX_SAFE_INTEGER,
          createdAt: null,
          episodes: unassignedEpisodes,
        });
      }
      return [String(program.id), grouped];
    }),
  );
  return {
    programs: progs,
    episodesByProgram: Object.fromEntries(entries) as Record<string, (typeof episodes)[number][]>,
    seasonsByProgram,
  };
}

export async function createProgram(p: { title: string; description?: string | null; imageUrl?: string | null }) {
  const db = assertDb(await getDb());
  const max = await db.select({ m: sql<number>`COALESCE(MAX(${programs.sortOrder}), 0)` }).from(programs);
  const nextOrder = Number(max[0]?.m ?? 0) + 1;
  await db.insert(programs).values({ ...p, sortOrder: nextOrder });
}

export async function updateProgram(
  id: number,
  p: { title?: string; description?: string | null; imageUrl?: string | null; sortOrder?: number },
) {
  const db = assertDb(await getDb());
  await db.update(programs).set(p).where(eq(programs.id, id));
}

export async function getProgramById(id: number) {
  const db = assertDb(await getDb());
  const rows = await db.select().from(programs).where(eq(programs.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function deleteProgram(id: number) {
  const db = assertDb(await getDb());
  // remove all episodes of the program first
  await db.delete(programEpisodes).where(eq(programEpisodes.programId, id));
  await db.delete(programSeasons).where(eq(programSeasons.programId, id));
  await db.delete(programs).where(eq(programs.id, id));
}

export async function reorderPrograms(idOrder: number[]) {
  const db = assertDb(await getDb());
  const ids = await db.select({ id: programs.id }).from(programs).where(inArray(programs.id, idOrder));
  const idSet = new Set(ids.map(x => x.id));
  await Promise.all(
    idOrder.map((id, idx) => (idSet.has(id) ? db.update(programs).set({ sortOrder: idx }).where(eq(programs.id, id)) : Promise.resolve())),
  );
}

async function assertSeasonBelongsToProgram(
  db: Awaited<ReturnType<typeof getDb>>,
  seasonId: number | null | undefined,
  programId: number,
) {
  if (seasonId === null || seasonId === undefined) return;
  const found = await assertDb(db)
    .select({ id: programSeasons.id })
    .from(programSeasons)
    .where(and(eq(programSeasons.id, seasonId), eq(programSeasons.programId, programId)))
    .limit(1);
  if (found.length === 0) throw new Error("الموسم المحدد لا يتبع هذا البرنامج");
}

export async function createEpisode(e: { programId: number; seasonId?: number | null; youtubeUrl: string; youtubeId: string; title: string; description?: string | null; broadcastDay?: string | null; broadcastTime?: string | null }) {
  const db = assertDb(await getDb());
  await assertSeasonBelongsToProgram(db, e.seasonId, e.programId);
  const max = await db
    .select({ m: sql<number>`COALESCE(MAX(${programEpisodes.sortOrder}), 0)` })
    .from(programEpisodes)
    .where(eq(programEpisodes.programId, e.programId));
  const nextOrder = Number(max[0]?.m ?? 0) + 1;
  await db.insert(programEpisodes).values({ ...e, sortOrder: nextOrder });
}

export async function updateEpisode(
  id: number,
  e: { youtubeUrl?: string; youtubeId?: string; title?: string; description?: string | null; sortOrder?: number; seasonId?: number | null; broadcastDay?: string | null; broadcastTime?: string | null },
) {
  const db = assertDb(await getDb());
  if (e.seasonId !== undefined) {
    const current = await db.select({ programId: programEpisodes.programId }).from(programEpisodes).where(eq(programEpisodes.id, id)).limit(1);
    if (current.length === 0) throw new Error("الحلقة غير موجودة");
    await assertSeasonBelongsToProgram(db, e.seasonId, current[0].programId);
  }
  await db.update(programEpisodes).set(e).where(eq(programEpisodes.id, id));
}

export async function createProgramSeason(input: { programId: number; title: string }) {
  const db = assertDb(await getDb());
  const max = await db
    .select({ m: sql<number>`COALESCE(MAX(${programSeasons.sortOrder}), 0)` })
    .from(programSeasons)
    .where(eq(programSeasons.programId, input.programId));
  await db.insert(programSeasons).values({ ...input, title: input.title.trim().slice(0, 255), sortOrder: Number(max[0]?.m ?? 0) + 1 });
  return { success: true } as const;
}

export async function updateProgramSeason(id: number, input: { title?: string; sortOrder?: number }) {
  const db = assertDb(await getDb());
  await db.update(programSeasons).set(input).where(eq(programSeasons.id, id));
  return { success: true } as const;
}

export async function deleteProgramSeason(id: number) {
  const db = assertDb(await getDb());
  await db.update(programEpisodes).set({ seasonId: null }).where(eq(programEpisodes.seasonId, id));
  await db.delete(programSeasons).where(eq(programSeasons.id, id));
  return { success: true } as const;
}

export async function reorderProgramSeasons(programId: number, idOrder: number[]) {
  const db = assertDb(await getDb());
  const ids = await db
    .select({ id: programSeasons.id })
    .from(programSeasons)
    .where(and(eq(programSeasons.programId, programId), inArray(programSeasons.id, idOrder)));
  const idSet = new Set(ids.map((row) => row.id));
  await Promise.all(
    idOrder.map((id, index) =>
      idSet.has(id) ? db.update(programSeasons).set({ sortOrder: index }).where(eq(programSeasons.id, id)) : Promise.resolve(),
    ),
  );
  return { success: true } as const;
}

/** Public: top news articles by views over the last 7 days. */
export async function weeklyTopNews(limit = 5) {
  const db = assertDb(await getDb());
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  const rows = await db
    .select()
    .from(news)
    .where(sql`${news.createdAt} >= ${sevenDaysAgo}`)
    .orderBy(desc(news.views))
    .limit(limit);
  return rows;
}

export async function deleteEpisode(id: number) {
  const db = assertDb(await getDb());
  await db.delete(programEpisodes).where(eq(programEpisodes.id, id));
}

export async function reorderEpisodes(programId: number, idOrder: number[]) {
  const db = assertDb(await getDb());
  const ids = await db
    .select({ id: programEpisodes.id })
    .from(programEpisodes)
    .where(and(eq(programEpisodes.programId, programId), inArray(programEpisodes.id, idOrder)));
  const idSet = new Set(ids.map(x => x.id));
  await Promise.all(
    idOrder.map((id, idx) =>
      idSet.has(id) ? db.update(programEpisodes).set({ sortOrder: idx }).where(eq(programEpisodes.id, id)) : Promise.resolve(),
    ),
  );
}

/** Public: increment the view counter for an episode (+1, no dedupe rows). */
export async function recordEpisodeView(episodeId: number) {
  const db = assertDb(await getDb());
  // guard: only count real episodes
  const found = await db
    .select({ id: programEpisodes.id })
    .from(programEpisodes)
    .where(eq(programEpisodes.id, episodeId))
    .limit(1);
  if (found.length === 0) return { success: false } as const;
  await db
    .update(programEpisodes)
    .set({ viewCount: sql`${programEpisodes.viewCount} + 1` })
    .where(eq(programEpisodes.id, episodeId));
  return { success: true } as const;
}

/** Admin: mark one episode (or null) as the recommended episode of its program. */
export async function setRecommendedEpisode(programId: number, episodeId: number | null) {
  const db = assertDb(await getDb());
  if (episodeId !== null) {
    const found = await db
      .select({ id: programEpisodes.id })
      .from(programEpisodes)
      .where(and(eq(programEpisodes.id, episodeId), eq(programEpisodes.programId, programId)))
      .limit(1);
    if (found.length === 0) throw new Error("الحلقة غير موجودة في هذا البرنامج");
  }
  await db.update(programs).set({ recommendedEpisodeId: episodeId }).where(eq(programs.id, programId));
  return { success: true } as const;
}

/** Admin stats: episodes grouped by popularity (viewCount desc) with totals per program. */
export async function getProgramStats() {
  const db = assertDb(await getDb());
  const progs = await db.select().from(programs).orderBy(programs.sortOrder, desc(programs.createdAt));
  const eps = await db.select().from(programEpisodes).orderBy(desc(programEpisodes.viewCount), desc(programEpisodes.createdAt));
  const totals = new Map<number, number>();
  const maxEp = new Map<number, typeof eps[number]>();
  for (const ep of eps) {
    totals.set(ep.programId, (totals.get(ep.programId) ?? 0) + Number(ep.viewCount ?? 0));
    if (!maxEp.has(ep.programId)) maxEp.set(ep.programId, ep);
  }
  const programsViews = progs.map((p) => ({
    programId: p.id,
    title: p.title,
    totalViews: Number(totals.get(p.id) ?? 0),
    episodesCount: eps.filter((e) => e.programId === p.id).length,
    topEpisode: maxEp.get(p.id)?.title ?? null,
    topEpisodeViews: maxEp.get(p.id) ? Number(maxEp.get(p.id)!.viewCount ?? 0) : 0,
  }));
  const episodeViews = eps.map((e) => ({
    id: e.id,
    programId: e.programId,
    programTitle: progs.find((p) => p.id === e.programId)?.title ?? "",
    episodeTitle: e.title,
    viewCount: Number(e.viewCount ?? 0),
  }));
  return { programsViews, episodeViews } as const;
}

export async function uploadProgramImage(base64Data: string, mimeType: string): Promise<{ url: string }> {
  const raw = base64Data.includes(",") ? base64Data.split(",")[1] : base64Data;
  const buf = Buffer.from(raw, "base64");
  if (buf.length === 0 || buf.length > 4 * 1024 * 1024) {
    throw new Error("حجم الصورة غير صالح (الحد الأقصى 4 ميغابايت)");
  }
  const img = detectImageType(buf);
  if (!img) throw new Error("صيغة الملف غير صالحة، يجب أن تكون صورة (PNG/JPEG/WebP/GIF)");
  const ext = img.ext;
  const fileName = `program-${Date.now()}.${ext}`;
  const { url } = await storagePut(`program-images/${fileName}`, buf, img.mimeType);
  return { url };
}

// ============================================================
// Content Creator Academy (courses + lessons, same pattern as programs)
// ============================================================

export async function listAcademyCourses() {
  const db = assertDb(await getDb());
  const courses = await db.select().from(academyCourses).orderBy(academyCourses.sortOrder, desc(academyCourses.createdAt));
  const lessons = await db.select().from(academyLessons).orderBy(academyLessons.courseId, academyLessons.sortOrder, desc(academyLessons.createdAt));
  return courses.map((c) => ({
    ...c,
    lessons: lessons.filter((l) => l.courseId === c.id),
  }));
}
export async function createAcademyCourse(c: { name: string; description?: string | null; imageUrl?: string | null }) {
  const db = assertDb(await getDb());
  const max = await db.select({ m: sql<number>`COALESCE(MAX(${academyCourses.sortOrder}), 0)` }).from(academyCourses);
  await db.insert(academyCourses).values({ ...c, sortOrder: Number(max[0]?.m ?? 0) + 1, createdAt: Date.now(), updatedAt: Date.now() });
  return { success: true } as const;
}
export async function updateAcademyCourse(id: number, c: { name?: string; description?: string | null; imageUrl?: string | null; sortOrder?: number }) {
  const db = assertDb(await getDb());
  await db.update(academyCourses).set({ ...c, updatedAt: Date.now() }).where(eq(academyCourses.id, id));
  return { success: true } as const;
}
export async function deleteAcademyCourse(id: number) {
  const db = assertDb(await getDb());
  await db.delete(academyLessons).where(eq(academyLessons.courseId, id));
  await db.delete(academyCourses).where(eq(academyCourses.id, id));
  return { success: true } as const;
}
export async function reorderAcademyCourses(idOrder: number[]) {
  const db = assertDb(await getDb());
  const ids = await db.select({ id: academyCourses.id }).from(academyCourses).where(inArray(academyCourses.id, idOrder));
  const idSet = new Set(ids.map((x) => x.id));
  await Promise.all(
    idOrder.map((id, idx) =>
      idSet.has(id) ? db.update(academyCourses).set({ sortOrder: idx, updatedAt: Date.now() }).where(eq(academyCourses.id, id)) : Promise.resolve(),
    ),
  );
  return { success: true } as const;
}
export async function createAcademyLesson(e: { courseId: number; youtubeUrl: string; youtubeId: string; title: string; description?: string | null }) {
  const db = assertDb(await getDb());
  const max = await db
    .select({ m: sql<number>`COALESCE(MAX(${academyLessons.sortOrder}), 0)` })
    .from(academyLessons)
    .where(eq(academyLessons.courseId, e.courseId));
  await db.insert(academyLessons).values({ ...e, sortOrder: Number(max[0]?.m ?? 0) + 1, views: 0, createdAt: Date.now() });
  return { success: true } as const;
}
export async function updateAcademyLesson(id: number, e: { youtubeUrl?: string; youtubeId?: string; title?: string; description?: string | null; sortOrder?: number }) {
  const db = assertDb(await getDb());
  await db.update(academyLessons).set(e).where(eq(academyLessons.id, id));
  return { success: true } as const;
}
export async function deleteAcademyLesson(id: number) {
  const db = assertDb(await getDb());
  await db.delete(academyLessons).where(eq(academyLessons.id, id));
  return { success: true } as const;
}
export async function reorderAcademyLessons(courseId: number, idOrder: number[]) {
  const db = assertDb(await getDb());
  const ids = await db
    .select({ id: academyLessons.id })
    .from(academyLessons)
    .where(and(eq(academyLessons.courseId, courseId), inArray(academyLessons.id, idOrder)));
  const idSet = new Set(ids.map((x) => x.id));
  await Promise.all(
    idOrder.map((id, idx) =>
      idSet.has(id) ? db.update(academyLessons).set({ sortOrder: idx }).where(eq(academyLessons.id, id)) : Promise.resolve(),
    ),
  );
  return { success: true } as const;
}
export async function recordAcademyLessonView(lessonId: number) {
  const db = assertDb(await getDb());
  const found = await db
    .select({ id: academyLessons.id })
    .from(academyLessons)
    .where(eq(academyLessons.id, lessonId))
    .limit(1);
  if (found.length === 0) return { success: false } as const;
  await db.update(academyLessons).set({ views: sql`${academyLessons.views} + 1` }).where(eq(academyLessons.id, lessonId));
  return { success: true } as const;
}
export async function setRecommendedAcademyLesson(courseId: number, lessonId: number | null) {
  const db = assertDb(await getDb());
  if (lessonId !== null) {
    const found = await db
      .select({ id: academyLessons.id })
      .from(academyLessons)
      .where(and(eq(academyLessons.id, lessonId), eq(academyLessons.courseId, courseId)))
      .limit(1);
    if (found.length === 0) throw new Error("الدرس غير موجود في هذا الكورس");
  }
  await db.update(academyCourses).set({ recommendedLessonId: lessonId }).where(eq(academyCourses.id, courseId));
  return { success: true } as const;
}
export async function getAcademyStats() {
  const db = assertDb(await getDb());
  const courses = await db.select().from(academyCourses).orderBy(academyCourses.sortOrder);
  const lessons = await db.select().from(academyLessons).orderBy(desc(academyLessons.views), desc(academyLessons.createdAt));
  const totals = new Map<number, number>();
  const maxLesson = new Map<number, (typeof lessons)[number]>();
  for (const l of lessons) {
    totals.set(l.courseId, (totals.get(l.courseId) ?? 0) + Number(l.views ?? 0));
    if (!maxLesson.has(l.courseId)) maxLesson.set(l.courseId, l);
  }
  const coursesViews = courses.map((c) => ({
    courseId: c.id,
    title: c.name,
    totalViews: Number(totals.get(c.id) ?? 0),
    lessonsCount: lessons.filter((l) => l.courseId === c.id).length,
    topLesson: maxLesson.get(c.id)?.title ?? null,
    topLessonViews: maxLesson.get(c.id) ? Number(maxLesson.get(c.id)!.views ?? 0) : 0,
  }));
  const lessonViews = lessons.map((l) => ({
    id: l.id,
    courseId: l.courseId,
    courseTitle: courses.find((c) => c.id === l.courseId)?.name ?? "",
    lessonTitle: l.title,
    viewCount: Number(l.views ?? 0),
  }));
  return { coursesViews, lessonViews } as const;
}

// ============================================================
// Most viewed (top videos / top news)
// ============================================================
export async function topVideos(limit = 6) {
  const db = assertDb(await getDb());
  return db.select().from(videos).orderBy(desc(videos.views), desc(videos.createdAt)).limit(limit);
}
export async function topNews(limit = 6) {
  const db = assertDb(await getDb());
  return db.select().from(news).orderBy(desc(news.views), desc(news.createdAt)).limit(limit);
}
export async function recordVideoView(id: number) {
  const db = assertDb(await getDb());
  const found = await db.select({ id: videos.id }).from(videos).where(eq(videos.id, id)).limit(1);
  if (found.length === 0) return { success: false } as const;
  await db.update(videos).set({ views: sql`${videos.views} + 1` }).where(eq(videos.id, id));
  return { success: true } as const;
}
export async function recordNewsView(id: number) {
  const db = assertDb(await getDb());
  const found = await db.select({ id: news.id }).from(news).where(eq(news.id, id)).limit(1);
  if (found.length === 0) return { success: false } as const;
  await db.update(news).set({ views: sql`${news.views} + 1` }).where(eq(news.id, id));
  return { success: true } as const;
}
type RelatedNewsCandidate = {
  id: number;
  title: string;
  description?: string | null;
  fullContent?: string | null;
  category?: string | null;
  contentType?: string | null;
  isInfographic?: boolean | number | null;
  createdAt: Date | string | number;
};

const RELATED_STOP_WORDS = new Set([
  "هذا", "هذه", "ذلك", "تلك", "على", "الى", "إلى", "من", "في", "عن", "مع", "بعد", "قبل", "عند", "بين", "كما", "كان", "كانت", "يكون", "التي", "الذي", "ضمن", "حول", "عبر", "لدى", "خلال", "قناة", "سي", "بلس",
]);

function relatedKeywords(item: RelatedNewsCandidate) {
  return new Set(
    [item.title, item.description, item.fullContent]
      .filter(Boolean)
      .join(" ")
      .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, " ")
      .split(/\s+/)
      .map((word) => word.trim().toLowerCase())
      .filter((word) => word.length >= 3 && !RELATED_STOP_WORDS.has(word)),
  );
}

/** Sorts editorially related items by section, format and meaningful shared terms. */
export function rankRelatedNews<T extends RelatedNewsCandidate>(current: T, candidates: T[]) {
  const currentKeywords = relatedKeywords(current);
  return candidates
    .map((candidate) => {
      let score = 0;
      if (current.category && candidate.category === current.category) score += 100;
      if (current.contentType && candidate.contentType === current.contentType) score += 24;
      if (Boolean(current.isInfographic) === Boolean(candidate.isInfographic)) score += 6;

      const sharedTerms = Array.from(relatedKeywords(candidate)).filter((word) => currentKeywords.has(word)).length;
      score += Math.min(sharedTerms, 8) * 8;

      const publishedAt = new Date(candidate.createdAt).getTime();
      const ageInDays = Number.isFinite(publishedAt) ? Math.max(0, (Date.now() - publishedAt) / 86_400_000) : 365;
      score += Math.max(0, 12 - Math.floor(ageInDays / 7));
      return { candidate, score, publishedAt: Number.isFinite(publishedAt) ? publishedAt : 0 };
    })
    .sort((a, b) => b.score - a.score || b.publishedAt - a.publishedAt || b.candidate.id - a.candidate.id)
    .map(({ candidate }) => candidate);
}

export async function getRelatedNews(id: number, limit = 4) {
  const db = assertDb(await getDb());
  const currentRows = await db.select().from(news).where(eq(news.id, id)).limit(1);
  const current = currentRows[0];
  if (!current) return [];

  // Read a small, recent candidate window then apply editorial ranking in one place.
  // This avoids duplicate fallback items while retaining a responsive indexed query.
  const candidates = await db
    .select()
    .from(news)
    .where(sql`${news.id} != ${id}`)
    .orderBy(desc(news.createdAt))
    .limit(48);
  return rankRelatedNews(current, candidates).slice(0, limit);
}

// ============================================================
// Comments on news detail pages (likes + nested replies)
// ============================================================
export async function listNewsComments(newsId: number) {
  const db = assertDb(await getDb());
  const rows = await db.select().from(newsComments).where(eq(newsComments.newsId, newsId)).orderBy(newsComments.createdAt);
  const byId = new Map(rows.map((r) => [r.id, { ...r, replies: [] as typeof rows }]));
  const roots: (typeof rows[number] & { replies: typeof rows })[] = [];
  for (const row of rows) {
    const node = byId.get(row.id)!;
    if (row.parentId && byId.has(row.parentId)) {
      byId.get(row.parentId)!.replies.push(node as never);
    } else {
      roots.push(node as never);
    }
  }
  return roots.sort((a, b) => Number(b.likeCount ?? 0) - Number(a.likeCount ?? 0));
}
export async function addNewsComment(c: { newsId: number; authorName?: string | null; body: string; parentId?: number | null }) {
  const db = assertDb(await getDb());
  if (!c.body.trim()) throw new Error("لا يمكن إرسال تعليق فارغ");
  if (c.body.length > 1000) throw new Error("التعليق طويل جدًا (الحد 1000 حرف)");
  if (c.parentId) {
    const parent = await db.select({ id: newsComments.id, newsId: newsComments.newsId }).from(newsComments).where(eq(newsComments.id, c.parentId)).limit(1);
    if (parent.length === 0 || parent[0].newsId !== c.newsId) throw new Error("الرد غير صالح");
  }
  await db.insert(newsComments).values({ newsId: c.newsId, authorName: c.authorName || null, body: c.body, likeCount: 0, parentId: c.parentId ?? null, createdAt: Date.now() });
  return { success: true } as const;
}
export async function likeNewsComment(id: number) {
  const db = assertDb(await getDb());
  await db.update(newsComments).set({ likeCount: sql`${newsComments.likeCount} + 1` }).where(eq(newsComments.id, id));
  return { success: true } as const;
}
export async function deleteNewsComment(id: number) {
  const db = assertDb(await getDb());
  await db.delete(newsComments).where(eq(newsComments.id, id));
  return { success: true } as const;
}

// ============================================================
// Visitor submissions ("شاركنا خبرًا") → Telegram later via scheduled
// ============================================================
export async function createSubmission(s: { authorName?: string | null; body: string; contactInfo?: string | null; fileName?: string | null; fileUrl?: string | null }) {
  const db = assertDb(await getDb());
  if (!s.body.trim()) throw new Error("لا يمكن إرسال نموذج فارغ");
  if (s.body.length > 2000) throw new Error("النص طويل جدًا (الحد 2000 حرف)");
  await db.insert(contactSubmissions).values({ ...s, telegramSent: 0, createdAt: Date.now() });
  return { success: true } as const;
}
export async function listSubmissions() {
  const db = assertDb(await getDb());
  return db.select().from(contactSubmissions).orderBy(desc(contactSubmissions.createdAt));
}
export async function markSubmissionTelegramSent(id: number) {
  const db = assertDb(await getDb());
  await db.update(contactSubmissions).set({ telegramSent: 1 }).where(eq(contactSubmissions.id, id));
  return { success: true } as const;
}
export async function deleteSubmission(id: number) {
  const db = assertDb(await getDb());
  await db.delete(contactSubmissions).where(eq(contactSubmissions.id, id));
  return { success: true } as const;
}

// ============================================================
// Ads (image or AdSense, positions: top | mid | bottom)
// ============================================================
export async function listAds() {
  const db = assertDb(await getDb());
  return db.select().from(ads).orderBy(ads.positionKey, ads.createdAt);
}
export async function saveAd(a: { id?: number; title: string; positionKey: "top" | "mid" | "bottom"; linkUrl?: string | null; imageUrl?: string | null; adSenseCode?: string | null; isActive?: number }) {
  const db = assertDb(await getDb());
  if (a.id) {
    const { id: _id, ...fields } = a;
    await db.update(ads).set(fields).where(eq(ads.id, a.id));
    return { success: true } as const;
  }
  await db.insert(ads).values({ ...a, isActive: a.isActive ?? 1, createdAt: Date.now() });
  return { success: true } as const;
}
export async function deleteAd(id: number) {
  const db = assertDb(await getDb());
  await db.delete(ads).where(eq(ads.id, id));
  return { success: true } as const;
}
export async function getActiveAds() {
  const db = assertDb(await getDb());
  void keepAlive(autoExpireVerifiedAds(db));
  return db.select().from(ads).where(eq(ads.isActive, 1)).orderBy(ads.positionKey, desc(ads.createdAt));
}

/** Auto-expire verified-user ads past their paid duration (stored as JSON in body? No — duration is in lamma_ad_requests; here we expire rows whose approvedAt + durationMs passed, encoded in body JSON `durationMs`). */
async function autoExpireVerifiedAds(rawDb: Awaited<ReturnType<typeof getDb>>) {
  const db = assertDb(rawDb);
  const now = Date.now();
  // Verified-user ads carry body like '{"durationMs":...}' (JSON object). Parse and expire.
  const rows = await db.select().from(ads).where(eq(ads.isActive, 1));
  for (const row of rows) {
    let durationMs: number | null = null;
    try {
      const parsed = row.body ? JSON.parse(row.body) : null;
      durationMs = parsed && typeof parsed === "object" && "durationMs" in parsed && typeof parsed.durationMs === "number" ? (parsed.durationMs as number) : null;
    } catch {
      // not JSON — regular admin ad, skip
    }
    const createdAtMs = row.createdAt ?? 0;
    if (durationMs !== null && createdAtMs && now - createdAtMs > durationMs) {
      await db!.update(ads).set({ isActive: 0 }).where(eq(ads.id, row.id)).catch(() => {});
    }
  }
}

/** Public: register one ad impression (best-effort increment; the counter is for admin reporting). */
export async function recordAdImpression(adId: number): Promise<{ views: number }> {
  if (!Number.isFinite(adId) || adId < 1) return { views: 0 };
  try {
    const db = assertDb(await getDb());
    const rows = await db.select({ views: ads.viewsCount }).from(ads).where(eq(ads.id, adId)).limit(1);
    if (!rows.length) return { views: 0 };
    void keepAlive(autoExpireVerifiedAds(db));
    await db.update(ads).set({ viewsCount: rows[0].views + 1 }).where(eq(ads.id, adId)).catch(() => {});
    return { views: rows[0].views + 1 };
  } catch {
    return { views: 0 };
  }
}

/** Public: verified-projects listing — active verified-user ads (from blue users). */
export async function listVerifiedProjectAds() {
  const db = assertDb(await getDb());
  // ننتظر انتهاء صلاحية الإعلانات قبل القراءة حتى لا يظهر إعلان منتهٍ في الطلب نفسه.
  await autoExpireVerifiedAds(db).catch(() => {});
  const rows = await db
    .select({
      id: ads.id,
      title: ads.title,
      body: ads.body,
      imageUrl: ads.imageUrl,
      linkUrl: ads.linkUrl,
      viewsCount: ads.viewsCount,
      createdAt: ads.createdAt,
    })
    .from(ads)
    .where(eq(ads.isActive, 1))
    .orderBy(desc(ads.createdAt));
  // Verified-user ad titles look like "[lamma_ad_123] مشروع X" — strip the prefix for display.
  return rows.map(r => {
    const title = (r.title ?? "").replace(/^\[lamma_ad_\d+\]\s*/, "");
    let body = r.body ?? "";
    if (body.startsWith("{")) {
      try {
        const parsed = JSON.parse(body);
        body = typeof parsed === "object" && parsed && "text" in parsed ? String(parsed.text) : "";
      } catch {
        /* keep raw */
      }
    }
    return { ...r, title, body };
  });
}

// ============================================================
// Academy image upload
// ============================================================
export async function uploadAcademyImage(base64Data: string, mimeType: string): Promise<{ url: string }> {
  const raw = base64Data.includes(",") ? base64Data.split(",")[1] : base64Data;
  const buf = Buffer.from(raw, "base64");
  if (buf.length === 0 || buf.length > 4 * 1024 * 1024) {
    throw new Error("حجم الصورة غير صالح (الحد الأقصى 4 ميغابايت)");
  }
  const img = detectImageType(buf);
  if (!img) throw new Error("صيغة الملف غير صالحة، يجب أن تكون صورة (PNG/JPEG/WebP/GIF)");
  const ext = img.ext;
  const fileName = `academy-${Date.now()}.${ext}`;
  const { url } = await storagePut(`academy-images/${fileName}`, buf, img.mimeType);
  return { url };
}

// ============================================================
// Web push subscriptions (end users via Google login)
// ============================================================
export type PushPreferences = {
  breakingNewsEnabled?: boolean;
  programAlertsEnabled?: boolean;
  importantStreamAlertsEnabled?: boolean;
};

export type PushCategory = "breakingNews" | "programAlerts" | "importantStreamAlerts";

export type PushSubscriptionInput = PushPreferences & {
  userId?: number | null;
  endpoint: string;
  p256dh: string;
  authKey: string;
  userAgent?: string | null;
};

/** Pure recipient filter kept separate so preference behavior is testable without sending push traffic. */
export function filterPushSubscriptions<T extends PushPreferences>(subs: T[], category: PushCategory) {
  return subs.filter((sub) => {
    if (category === "breakingNews") return sub.breakingNewsEnabled !== false;
    if (category === "programAlerts") return sub.programAlertsEnabled !== false;
    return sub.importantStreamAlertsEnabled !== false;
  });
}

export async function savePushSubscription(s: PushSubscriptionInput) {
  const db = assertDb(await getDb());
  // Upsert by endpoint (dedupe) — update auth/p256dh in case the browser rotated keys.
  // Omitted preferences deliberately keep the existing values so background key refreshes
  // cannot silently undo a viewer's category choices.
  const existing = await db
    .select({
      id: pushSubscriptions.id,
      userId: pushSubscriptions.userId,
      userAgent: pushSubscriptions.userAgent,
      breakingNewsEnabled: pushSubscriptions.breakingNewsEnabled,
      programAlertsEnabled: pushSubscriptions.programAlertsEnabled,
      importantStreamAlertsEnabled: pushSubscriptions.importantStreamAlertsEnabled,
    })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, s.endpoint))
    .limit(1);
  if (existing.length > 0) {
    const current = existing[0];
    const updateValues: {
      p256dh: string;
      authKey: string;
      userId: number | null;
      userAgent: string | null;
      breakingNewsEnabled?: boolean;
      programAlertsEnabled?: boolean;
      importantStreamAlertsEnabled?: boolean;
    } = {
      p256dh: s.p256dh,
      authKey: s.authKey,
      userId: s.userId ?? current.userId,
      userAgent: s.userAgent ?? current.userAgent,
    };
    if (s.breakingNewsEnabled !== undefined) updateValues.breakingNewsEnabled = s.breakingNewsEnabled;
    if (s.programAlertsEnabled !== undefined) updateValues.programAlertsEnabled = s.programAlertsEnabled;
    if (s.importantStreamAlertsEnabled !== undefined) updateValues.importantStreamAlertsEnabled = s.importantStreamAlertsEnabled;
    await db.update(pushSubscriptions).set(updateValues).where(eq(pushSubscriptions.id, current.id));
    return { success: true } as const;
  }
  await db.insert(pushSubscriptions).values({
    endpoint: s.endpoint,
    p256dh: s.p256dh,
    authKey: s.authKey,
    userId: s.userId ?? null,
    userAgent: s.userAgent ?? null,
    breakingNewsEnabled: s.breakingNewsEnabled ?? true,
    programAlertsEnabled: s.programAlertsEnabled ?? true,
    importantStreamAlertsEnabled: s.importantStreamAlertsEnabled ?? true,
    createdAt: Date.now(),
  });
  return { success: true } as const;
}
export async function listPushSubscriptions() {
  const db = assertDb(await getDb());
  return db.select().from(pushSubscriptions).orderBy(desc(pushSubscriptions.createdAt));
}

/** Best-effort, opt-in push notification for a user's story interaction. */
export function notifyStoryOwnerPush(...args: Parameters<typeof notifyStoryOwnerPushImpl>): ReturnType<typeof notifyStoryOwnerPushImpl> {
  return keepAlive(notifyStoryOwnerPushImpl(...args)) as ReturnType<typeof notifyStoryOwnerPushImpl>;
}

async function notifyStoryOwnerPushImpl(userId: number, payload: { title: string; body: string; storyId: number; kind: "vote" | "question" }) {
  const db = assertDb(await getDb());
  const preference = await db.select({ enabled: lammaStoryPushPreferences.enabled }).from(lammaStoryPushPreferences).where(eq(lammaStoryPushPreferences.userId, userId)).limit(1);
  if (!preference[0]?.enabled) return { sent: 0, optedIn: false };
  const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  if (!subs.length) return { sent: 0, optedIn: true };
  const webpush = await import("./webPush").catch(() => null);
  if (!webpush) return { sent: 0, optedIn: true };
  const vapid = await getOrSeedVapidKeys();
  if (!vapid) return { sent: 0, optedIn: true };
  webpush.setVapidDetails((process.env.VAPID_SUBJECT || "mailto:admin@cplus.tv"), vapid.publicKey, vapid.privateKey);
  const message = JSON.stringify({ ...payload, ts: Date.now() });
  let sent = 0;
  await Promise.all(subs.map(async sub => {
    const endpointHint = createHash("sha256").update(sub.endpoint).digest("hex").slice(0, 16);
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.authKey } }, message);
      sent += 1;
      await db.insert(lammaStoryPushDeliveries).values({ userId, storyId: payload.storyId, kind: payload.kind, status: "sent", endpointHint, completedAt: new Date() });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message.slice(0, 500) : "تعذر تسليم الإشعار";
      await db.insert(lammaStoryPushDeliveries).values({ userId, storyId: payload.storyId, kind: payload.kind, status: "failed", endpointHint, errorMessage, completedAt: new Date() });
    }
  }));
  return { sent, optedIn: true };
}

/** Removes a push subscription by its endpoint (owner-initiated unsubscribe). */
export async function deletePushSubscription(endpoint: string) {
  const db = assertDb(await getDb());
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
  return { success: true } as const;
}

// ============================================================
// Web push delivery — best-effort delivery to registered subscriptions
// ============================================================

/**
 * Notify subscribers about newly activated breaking news.
 * The guaranteed owner notification always fires; encrypted browser push
 * delivery (VAPID + AES-128-GCM per the Web Push protocol) is attempted on
 * each live subscription using a persistent VAPID keypair stored in
 * channelSettings so the browser keeps its subscription, and dead endpoints
 * are silently skipped so a failure never blocks the admin save.
 */
export async function notifyPushSubscribers(items: { headline: string; isActive?: string | null; newsUrl?: string | null }[]) {
  const active = items.filter((i) => (i.isActive ?? "yes") !== "no" && i.headline.trim());
  if (active.length === 0) return;
  const headline = active[0].headline.slice(0, 200);
  const url = active[0].newsUrl?.trim() || "/";
  void notifyOwner({ title: "خبر عاجل — قناة سي بلس الفضائية", content: headline }).catch(() => {});
  const subs = filterPushSubscriptions(await listPushSubscriptions(), "breakingNews");
  if (subs.length === 0) return;
  try {
    const webpush = await import("./webPush").catch(() => null);
    if (!webpush) return;
    const vapid = await getOrSeedVapidKeys();
    if (!vapid) return;
    webpush.setVapidDetails((process.env.VAPID_SUBJECT || "mailto:admin@cplus.tv"), vapid.publicKey, vapid.privateKey);
    const payload = JSON.stringify({ title: "خبر عاجل — قناة سي بلس الفضائية", body: headline, url, kind: "breaking-news", ts: Date.now() });
    for (const sub of subs) {
      void webpush
        .sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.authKey } }, payload)
        .catch(() => {
          /* drop dead subscriptions silently */
        });
    }
  } catch {
    /* non-blocking */
  }
}

/**
 * Notify push subscribers about a newly published program episode.
 * Best-effort delivery (same pattern as notifyPushSubscribers): owner
 * notification always fires, browser push is attempted per subscription,
 * dead endpoints are silently dropped so failures never block the admin save.
 */
export async function notifyNewEpisode(programTitle: string, episodeTitle: string, url = "/programs") {
  const title = episodeTitle.slice(0, 120);
  const body = `حلقة جديدة من ${programTitle.slice(0, 80)}: ${title}`;
  void notifyOwner({ title: `حلقة جديدة — ${programTitle.slice(0, 60)}`, content: body }).catch(() => {});
  const subs = filterPushSubscriptions(await listPushSubscriptions(), "programAlerts");
  if (subs.length === 0) return;
  try {
    const webpush = await import("./webPush").catch(() => null);
    if (!webpush) return;
    const vapid = await getOrSeedVapidKeys();
    if (!vapid) return;
    webpush.setVapidDetails((process.env.VAPID_SUBJECT || "mailto:admin@cplus.tv"), vapid.publicKey, vapid.privateKey);
    const payload = JSON.stringify({ title: "حلقة جديدة — قناة سي بلس الفضائية", body, url, ts: Date.now(), kind: "episode" });
    for (const sub of subs) {
      void webpush
        .sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.authKey } }, payload)
        .catch(() => {
          /* drop dead subscriptions silently */
        });
    }
  } catch {
    /* non-blocking */
  }
}

let vapidCache: { publicKey: string; privateKey: string } | null = null;
/** Loads (or seeds and stores) the VAPID keypair used for push notifications. */
async function getOrSeedVapidKeys(): Promise<{ publicKey: string; privateKey: string } | null> {
  if (vapidCache) return vapidCache;
  try {
    const webpush = await import("./webPush").catch(() => null);
    if (!webpush) return null;
    const db = assertDb(await getDb());
    const row = await db
      .select({ settingValue: channelSettings.settingValue })
      .from(channelSettings)
      .where(eq(channelSettings.settingKey, "cplus_vapid_keypair"))
      .limit(1);
    if (row[0]?.settingValue) {
      try {
        vapidCache = JSON.parse(row[0].settingValue);
      } catch {
        /* seed below */
      }
    }
    if (!vapidCache) {
      vapidCache = await webpush.generateVAPIDKeys();
      await db
        .insert(channelSettings)
        .values({ settingKey: "cplus_vapid_keypair", settingValue: JSON.stringify(vapidCache) })
        .onConflictDoUpdate({ target: channelSettings.settingKey, set: { settingValue: JSON.stringify(vapidCache) } });
    }
    return vapidCache;
  } catch {
    return null;
  }
}

/** Server-side public VAPID key so the client can subscribe to push. */
export async function getVapidPublicKey(): Promise<string | null> {
  const keys = await getOrSeedVapidKeys();
  return keys?.publicKey ?? null;
}

// ============ "ذكّرني بالبث" (Stream Reminders) ============

/**
 * Opt in to a push notification when the channel goes live.
 * Upserts by endpoint so repeat taps update the same row.
 */
export async function saveStreamReminder(s: { endpoint: string; p256dh: string; authKey: string; memberId?: string | null }) {
  const db = assertDb(await getDb());
  const existing = await db
    .select({ id: streamReminders.id })
    .from(streamReminders)
    .where(eq(streamReminders.endpoint, s.endpoint))
    .limit(1);
  if (existing.length > 0) {
    await db
      .update(streamReminders)
      .set({
        p256dh: s.p256dh,
        authKey: s.authKey,
        memberId: s.memberId ?? null,
        updatedAt: Date.now(),
      } as never)
      .where(eq(streamReminders.endpoint, s.endpoint));
    return { success: true, updated: true } as const;
  }
  await db.insert(streamReminders).values({
    endpoint: s.endpoint,
    p256dh: s.p256dh,
    authKey: s.authKey,
    memberId: s.memberId ?? null,
    createdAt: Date.now(),
  } as never);
  return { success: true, updated: false } as const;
}

/**
 * Cancel a stream reminder (owner-initiated or when the push endpoint dies).
 */
export async function deleteStreamReminder(endpoint: string) {
  const db = assertDb(await getDb());
  await db.delete(streamReminders).where(eq(streamReminders.endpoint, endpoint));
  return { success: true } as const;
}

/** Whether the current endpoint already has an active reminder (for UI state). */
export async function hasStreamReminder(endpoint: string): Promise<boolean> {
  const db = assertDb(await getDb());
  const rows = await db
    .select({ id: streamReminders.id })
    .from(streamReminders)
    .where(eq(streamReminders.endpoint, endpoint))
    .limit(1);
  return rows.length > 0;
}

/** Total reminder opt-in count (shown in the admin dashboard). */
export async function countStreamReminders(): Promise<number> {
  const db = assertDb(await getDb());
  const rows = await db
    .select({ id: streamReminders.id })
    .from(streamReminders);
  return rows.length;
}

/**
 * Fire a push notification to everyone who asked to be reminded when
 * the channel goes live. Dead endpoints are silently dropped.
 * Called whenever the admin panel saves cplus_live_stream with isLive=true.
 */
export function notifyStreamStarted(...args: Parameters<typeof notifyStreamStartedImpl>): ReturnType<typeof notifyStreamStartedImpl> {
  return keepAlive(notifyStreamStartedImpl(...args)) as ReturnType<typeof notifyStreamStartedImpl>;
}

async function notifyStreamStartedImpl(title?: string | null) {
  // Keep the legacy "remind me" table working while also honoring the
  // unified category preference for regular PWA subscriptions. Deduplication
  // by endpoint prevents a viewer who enabled both flows from getting two pushes.
  const [reminderSubs, preferredSubs] = await Promise.all([
    listStreamReminders(),
    listPushSubscriptions().then((rows) => filterPushSubscriptions(rows, "importantStreamAlerts")),
  ]);
  const recipients = new Map<string, { endpoint: string; p256dh: string; authKey: string }>();
  for (const sub of reminderSubs) recipients.set(sub.endpoint, { endpoint: sub.endpoint, p256dh: sub.p256dh, authKey: sub.authKey });
  for (const sub of preferredSubs) recipients.set(sub.endpoint, { endpoint: sub.endpoint, p256dh: sub.p256dh, authKey: sub.authKey });
  if (recipients.size === 0) return;
  try {
    const webpush = await import("./webPush").catch(() => null);
    if (!webpush) return;
    const vapid = await getOrSeedVapidKeys();
    if (!vapid) return;
    webpush.setVapidDetails((process.env.VAPID_SUBJECT || "mailto:admin@cplus.tv"), vapid.publicKey, vapid.privateKey);
    const liveTitle = title?.trim() ? ` ${title.slice(0, 60)}` : "";
    const payload = JSON.stringify({
      title: "نحن على الهواء الآن! — قناة سي بلس الفضائية",
      body: `بث مباشر${liveTitle} — شاهد الآن من الصفحة الرئيسية`,
      url: "/",
      ts: Date.now(),
      kind: "stream",
    });
    for (const sub of Array.from(recipients.values())) {
      void webpush
        .sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.authKey } }, payload)
        .catch(() => {
          /* drop dead subscriptions silently */
        });
    }
  } catch {
    /* non-blocking */
  }
}

/**
 * Send a reminder push to all stream-reminder subscribers when the next
 * expected stream time is within the next 10 minutes (used by the
 * /api/scheduled/stream-t10 cron to fire an automatic pre-stream reminder).
 * Idempotent: skips streams already in progress or without a future window.
 */
export async function notifyStreamReminderT10() {
  const db = assertDb(await getDb());
  // cplus_next_stream_at holds an epoch ms string; only fire if it lands
  // in the next 10 minutes and the channel is not currently live.
  let streamSetting: { settingValue: string | null } | undefined;
  let reminderSetting: { settingValue: string | null } | undefined;
  try {
    [streamSetting, reminderSetting] = await Promise.all([
      db.select().from(channelSettings).where(eq(channelSettings.settingKey, "cplus_live_stream")).limit(1).then((rows) => rows[0]),
      db.select().from(channelSettings).where(eq(channelSettings.settingKey, "cplus_next_stream_at")).limit(1).then((rows) => rows[0]),
    ]);
  } catch {
    /* settings table may not have these rows */
  }
  const liveValue = (streamSetting?.settingValue ?? null);
  let isLive = false;
  let title: string | null = null;
  try {
    const parsed = liveValue ? JSON.parse(liveValue) : null;
    if (parsed && typeof parsed === "object") {
      isLive = Boolean(parsed.isLive);
      title = parsed.title ?? null;
    }
  } catch {
    /* not JSON */
  }
  if (isLive) return { fired: false, reason: "live" };
  const rawNext = reminderSetting?.settingValue ?? null;
  const nextMs = rawNext ? Number(rawNext) : NaN;
  const now = Date.now();
  if (!Number.isFinite(nextMs) || nextMs < now || nextMs > now + 10 * 60_000) {
    return { fired: false, reason: "outside-window" };
  }
  const subs = await listStreamReminders();
  if (subs.length === 0) return { fired: false, reason: "no-subscribers" };
  try {
    const webpush = await import("./webPush").catch(() => null);
    if (!webpush) return { fired: false, reason: "no-webpush" };
    const vapid = await getOrSeedVapidKeys();
    if (!vapid) return { fired: false, reason: "no-vapid" };
    webpush.setVapidDetails((process.env.VAPID_SUBJECT || "mailto:admin@cplus.tv"), vapid.publicKey, vapid.privateKey);
    const when = new Date(nextMs).toLocaleString("ar-IQ", { weekday: "long", hour: "2-digit", minute: "2-digit" });
    const liveTitle = title?.trim() ? ` ${title.slice(0, 60)}` : "";
    const payload = JSON.stringify({
      title: "⏰ البث يبدأ خلال 10 دقائق! — قناة سي بلس الفضائية",
      body: `استعدوا${liveTitle} — ${when} على الصفحة الرئيسية`,
      ts: now,
      kind: "stream",
    });
    for (const sub of subs) {
      void webpush
        .sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.authKey } }, payload)
        .catch(() => {
          /* drop dead subscriptions silently */
        });
    }
    return { fired: true, subscribers: subs.length };
  } catch {
    return { fired: false, reason: "send-error" };
  }
}

export async function listStreamReminders() {
  const db = assertDb(await getDb());
  return db.select().from(streamReminders);
}

/**
 * Fire a push notification to everyone who asked to be reminded when
 * the broadcast ends, along with the expected next stream time.
 * Called whenever the admin panel saves cplus_live_stream with isLive=false
 * after a live session, or explicitly when ending the stream.
 */
export function notifyStreamEnded(...args: Parameters<typeof notifyStreamEndedImpl>): ReturnType<typeof notifyStreamEndedImpl> {
  return keepAlive(notifyStreamEndedImpl(...args)) as ReturnType<typeof notifyStreamEndedImpl>;
}

async function notifyStreamEndedImpl(nextAtMs?: number | null) {
  const subs = await listStreamReminders();
  if (subs.length === 0) return;
  try {
    const webpush = await import("./webPush").catch(() => null);
    if (!webpush) return;
    const vapid = await getOrSeedVapidKeys();
    if (!vapid) return;
    webpush.setVapidDetails((process.env.VAPID_SUBJECT || "mailto:admin@cplus.tv"), vapid.publicKey, vapid.privateKey);
    let nextInfo = "";
    let nextAt: string | null = null;
    if (typeof nextAtMs === "number" && nextAtMs > Date.now()) {
      const d = new Date(nextAtMs);
      const when = d.toLocaleString("ar-IQ", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
      nextInfo = ` البث القادم المتوقع: ${when}`;
      nextAt = when;
    }
    const payload = JSON.stringify({
      title: "انتهى البث — قناة سي بلس الفضائية",
      body: `شكرًا لمتابعتكم!${nextInfo} — تابعونا على الصفحة الرئيسية`,
      ts: Date.now(),
      kind: "stream",
      nextAt,
    });
    for (const sub of subs) {
      void webpush
        .sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.authKey } }, payload)
        .catch(() => {
          /* drop dead subscriptions silently */
        });
    }
  } catch {
    /* non-blocking */
  }
}
