/**
 * المهام المجدولة على Cloudflare Cron Triggers (مجانية).
 * Cron واحد كل 5 دقائق يشغّل كل المهام؛ كل مهمة آمنة للتكرار (idempotent)
 * لأنها تفحص قاعدة البيانات وتنشر فقط ما حان موعده ولم يُنشر بعد.
 *
 * يستبدل معالجات Manus القديمة: scheduled-news-publisher، scheduled-stream-t10،
 * scheduled-lamma-story-publisher، scheduled-lamma-story-recurring، scheduled-telegram-publisher.
 */
import { and, desc, eq, isNotNull, lte, ne, sql } from "drizzle-orm";
import { breakingNews, lammaStories, lammaStorySchedules, lammaStoryTemplates } from "../drizzle/schema";
import { getDb } from "./db";
import { publishScheduledNews, notifyStreamReminderT10 } from "./content";

type Result = { task: string; ok: boolean; detail?: unknown };

function nextRun(date: Date, recurrence: "daily" | "weekly" | "monthly") {
  const next = new Date(date);
  if (recurrence === "daily") next.setUTCDate(next.getUTCDate() + 1);
  else if (recurrence === "weekly") next.setUTCDate(next.getUTCDate() + 7);
  else next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
}

/** ينشر قصص لمّة المجدولة التي حان موعدها. */
async function publishDueStories(now: Date) {
  const d = await getDb();
  if (!d) return { published: 0 };
  const due = await d
    .select({ id: lammaStories.id })
    .from(lammaStories)
    .where(and(eq(lammaStories.status, "scheduled"), isNotNull(lammaStories.scheduledAt), lte(lammaStories.scheduledAt, now)))
    .limit(50);
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  for (const row of due) {
    await d
      .update(lammaStories)
      .set({ status: "published", scheduledAt: null, expiresAt, scheduleCronTaskUid: null })
      .where(and(eq(lammaStories.id, row.id), eq(lammaStories.status, "scheduled")));
  }
  return { published: due.length };
}

/** ينفّذ جدولات القصص المتكررة (يومية/أسبوعية/شهرية) التي حان موعدها. */
async function runRecurringStories(now: Date) {
  const d = await getDb();
  if (!d) return { published: 0 };
  const rows = await d
    .select({ schedule: lammaStorySchedules, template: lammaStoryTemplates })
    .from(lammaStorySchedules)
    .innerJoin(lammaStoryTemplates, eq(lammaStorySchedules.templateId, lammaStoryTemplates.id))
    .where(and(eq(lammaStorySchedules.status, "active"), lte(lammaStorySchedules.nextRunAt, now)))
    .limit(50);
  let published = 0;
  for (const row of rows) {
    // نحجز الدورة أولاً (تحديث مشروط بقيمة nextRunAt القديمة) لتجنّب النشر المزدوج.
    let next = nextRun(row.schedule.nextRunAt, row.schedule.recurrence);
    while (next.getTime() <= now.getTime()) next = nextRun(next, row.schedule.recurrence);
    const claimed = await d
      .update(lammaStorySchedules)
      .set({ nextRunAt: next })
      .where(and(eq(lammaStorySchedules.id, row.schedule.id), eq(lammaStorySchedules.nextRunAt, row.schedule.nextRunAt)))
      .returning({ id: lammaStorySchedules.id });
    if (claimed.length === 0) continue;
    await d.insert(lammaStories).values({
      userId: row.schedule.userId,
      mediaUrl: row.template.mediaUrl,
      mediaType: row.template.mediaType,
      caption: row.template.caption,
      status: "published",
      scheduledAt: null,
      expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      interactiveType: row.template.interactiveType,
      interactiveData: row.template.interactiveData,
      scheduleCronTaskUid: null,
    });
    published++;
  }
  return { published };
}

/** ينشر الأخبار العاجلة الجديدة في قناة تيليغرام عبر Bot API (مجاني). */
async function publishBreakingToTelegram() {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const channel = process.env.TELEGRAM_CHANNEL_ID?.trim();
  if (!token || !channel) return { sent: 0, reason: "telegram-not-configured" };
  const d = await getDb();
  if (!d) return { sent: 0 };
  const pending = await d
    .select()
    .from(breakingNews)
    .where(and(eq(breakingNews.isActive, "yes"), eq(breakingNews.telegramSent, "no"), ne(breakingNews.headline, ""), sql`${breakingNews.headline} IS NOT NULL`))
    .orderBy(desc(breakingNews.sortKey), desc(breakingNews.createdAt))
    .limit(3);
  const siteUrl = (process.env.PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
  let sent = 0;
  for (const item of pending) {
    const newsUrl = item.newsUrl?.trim() || (siteUrl ? `${siteUrl}/news/${item.id}` : "");
    const text = `📢 ${item.headline}${newsUrl ? `\n\n🔗 ${newsUrl}` : ""}`;
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: channel, text, disable_web_page_preview: false }),
    });
    const data = (await response.json().catch(() => ({}))) as { ok?: boolean };
    if (!data.ok) break; // نعيد المحاولة في الدورة التالية
    await d.update(breakingNews).set({ telegramSent: "yes" }).where(eq(breakingNews.id, item.id));
    sent++;
  }
  return { sent };
}

export async function runScheduledTasks(now = new Date()): Promise<Result[]> {
  const tasks: [string, () => Promise<unknown>][] = [
    ["news-publisher", () => publishScheduledNews()],
    ["stream-t10", () => notifyStreamReminderT10()],
    ["lamma-stories", () => publishDueStories(now)],
    ["lamma-recurring", () => runRecurringStories(now)],
    ["telegram-breaking", () => publishBreakingToTelegram()],
  ];
  const results: Result[] = [];
  for (const [task, run] of tasks) {
    try {
      results.push({ task, ok: true, detail: await run() });
    } catch (error) {
      console.error(`[cron] ${task} failed`, error);
      results.push({ task, ok: false, detail: error instanceof Error ? error.message : String(error) });
    }
  }
  return results;
}
