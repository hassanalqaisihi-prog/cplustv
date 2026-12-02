import { describe, it, expect } from "vitest";

describe.skipIf(!process.env.TELEGRAM_BOT_TOKEN?.trim())("Telegram publishing integration (scheduled endpoint readiness)", () => {
  it("TELEGRAM_BOT_TOKEN is configured and valid (getMe succeeds)", async () => {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    expect(token).toBeTruthy();
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const data = (await res.json()) as { ok?: boolean; result?: { username?: string } };
    expect(res.ok).toBe(true);
    expect(data.ok).toBe(true);
    expect(data.result?.username).toBe("cplus_news_bot");
  }, 30000);

  it("TELEGRAM_CHANNEL_ID is configured and bot has access to the channel (getChat succeeds)", async () => {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    const channel = process.env.TELEGRAM_CHANNEL_ID?.trim() || "@cplu_s";
    const res = await fetch(
      `https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(channel)}`,
    );
    const data = (await res.json()) as {
      ok?: boolean;
      result?: { type?: string; username?: string };
    };
    expect(res.ok).toBe(true);
    expect(data.ok).toBe(true);
    expect(data.result?.type).toBe("channel");
    expect(data.result?.username).toBe("cplu_s");
  }, 30000);
});
