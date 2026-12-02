export type ChatTarget = {
  peerId?: number | null;
  groupId?: number | null;
};

export function getDraftStorageKey(target: ChatTarget): string | null {
  if (target.peerId != null) return `lamma:draft:dm:${target.peerId}`;
  if (target.groupId != null) return `lamma:draft:group:${target.groupId}`;
  return null;
}

export function getLastChatStorageValue(target: ChatTarget): string | null {
  if (target.peerId != null) return `dm:${target.peerId}`;
  if (target.groupId != null) return `group:${target.groupId}`;
  return null;
}

export function getBoundedSearchIndex(currentIndex: number, total: number, delta: number): number {
  if (total <= 0) return 0;
  return Math.min(Math.max(currentIndex + delta, 0), total - 1);
}

export function getReceiptLabel(message: { senderId: number; readAt?: Date | string | null }, currentUserId: number): string | null {
  if (message.senderId !== currentUserId) return null;
  return message.readAt ? "مقروءة" : "تم التسليم";
}

export function isTypingIndicatorVisible(typingUntil?: Date | string | null, now = Date.now()): boolean {
  if (!typingUntil) return false;
  return new Date(typingUntil).getTime() > now;
}

export function isShortcutForSearch(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey">): boolean {
  return (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
}

export function isShortcutForReply(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey">): boolean {
  return (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "r";
}

export function getTargetMessageDomId(messageId: number): string {
  return `message-${messageId}`;
}

export type ChatMode = "dark" | "soft";

export const CHAT_MODE_STORAGE_KEY = "lamma:chat-mode";
export const CHAT_ACCENT_STORAGE_KEY = "lamma:chat-accent";
export const DEFAULT_CHAT_ACCENT = "#222590";

export function normalizeChatMode(value: string | null | undefined): ChatMode {
  return value === "soft" ? "soft" : "dark";
}

export function normalizeChatAccent(value: string | null | undefined): string {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : DEFAULT_CHAT_ACCENT;
}

export const VOICE_LANGUAGE_STORAGE_KEY = "lamma:voice-language";
export const DEFAULT_VOICE_LANGUAGE = "ar";
export const SUPPORTED_VOICE_LANGUAGES = ["ar", "en", "fr", "tr"] as const;
export type VoiceLanguage = typeof SUPPORTED_VOICE_LANGUAGES[number];

export function normalizeVoiceLanguage(value: string | null | undefined): VoiceLanguage {
  return (SUPPORTED_VOICE_LANGUAGES as readonly string[]).includes(value ?? "")
    ? value as VoiceLanguage
    : DEFAULT_VOICE_LANGUAGE;
}

export function getExportFileName(kind: "txt" | "pdf", targetLabel: string): string {
  const safeLabel = targetLabel.trim().replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "lamma-chat";
  return `${safeLabel}-summary.${kind}`;
}
