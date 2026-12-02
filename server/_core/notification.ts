/**
 * إشعارات مالك الموقع عبر بوت تيليغرام (مجاني).
 * اضبط السرّين TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID؛ بدونهما يُكتفى بسجل الخادم.
 */
import { getCfEnv, keepAlive } from "./cfEnv";

export type NotificationPayload = { title: string; content: string };

export function notifyOwner(...args: Parameters<typeof notifyOwnerImpl>): ReturnType<typeof notifyOwnerImpl> {
  return keepAlive(notifyOwnerImpl(...args)) as ReturnType<typeof notifyOwnerImpl>;
}

async function notifyOwnerImpl(payload: NotificationPayload): Promise<boolean> {
  const env = getCfEnv();
  const token = env?.TELEGRAM_BOT_TOKEN;
  const chatId = env?.TELEGRAM_CHAT_ID;
  const title = payload.title.trim().slice(0, 200);
  const content = payload.content.trim().slice(0, 3500);
  if (!token || !chatId) {
    console.log(`[notifyOwner] ${title}: ${content}`);
    return false;
  }
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: `${title}\n\n${content}`, disable_web_page_preview: true }),
    });
    return response.ok;
  } catch (error) {
    console.warn("[notifyOwner] Telegram error", error);
    return false;
  }
}
