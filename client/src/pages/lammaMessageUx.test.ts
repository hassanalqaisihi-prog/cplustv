import { describe, expect, it } from "vitest";
import {
  getBoundedSearchIndex,
  getDraftStorageKey,
  getLastChatStorageValue,
  getReceiptLabel,
  getTargetMessageDomId,
  isShortcutForReply,
  isShortcutForSearch,
  isTypingIndicatorVisible,
  normalizeChatAccent,
  normalizeChatMode,
  DEFAULT_CHAT_ACCENT,
  DEFAULT_VOICE_LANGUAGE,
  normalizeVoiceLanguage,
  getExportFileName,
} from "./lammaMessageUx";

describe("Lamma message UX helpers", () => {
  it("creates stable draft and last-chat keys for direct and group conversations", () => {
    expect(getDraftStorageKey({ peerId: 42, groupId: null })).toBe("lamma:draft:dm:42");
    expect(getDraftStorageKey({ peerId: null, groupId: 7 })).toBe("lamma:draft:group:7");
    expect(getDraftStorageKey({ peerId: null, groupId: null })).toBeNull();
    expect(getLastChatStorageValue({ peerId: 42, groupId: null })).toBe("dm:42");
    expect(getLastChatStorageValue({ peerId: null, groupId: 7 })).toBe("group:7");
  });

  it("keeps search navigation inside the available result range", () => {
    expect(getBoundedSearchIndex(0, 3, -1)).toBe(0);
    expect(getBoundedSearchIndex(1, 3, 1)).toBe(2);
    expect(getBoundedSearchIndex(2, 3, 1)).toBe(2);
    expect(getBoundedSearchIndex(0, 0, 1)).toBe(0);
  });

  it("exposes clear delivery/read states and the temporary navigation target id", () => {
    expect(getReceiptLabel({ senderId: 9, readAt: null }, 9)).toBe("تم التسليم");
    expect(getReceiptLabel({ senderId: 9, readAt: new Date() }, 9)).toBe("مقروءة");
    expect(getReceiptLabel({ senderId: 9, readAt: null }, 4)).toBeNull();
    expect(getTargetMessageDomId(123)).toBe("message-123");
  });

  it("shows typing only while the server-provided presence window is active", () => {
    const now = Date.parse("2026-08-23T09:00:00.000Z");
    expect(isTypingIndicatorVisible(new Date(now + 4_000), now)).toBe(true);
    expect(isTypingIndicatorVisible(new Date(now - 1), now)).toBe(false);
    expect(isTypingIndicatorVisible(null, now)).toBe(false);
  });

  it("recognizes platform keyboard shortcuts for search and quick reply", () => {
    expect(isShortcutForSearch({ key: "k", ctrlKey: true, metaKey: false })).toBe(true);
    expect(isShortcutForSearch({ key: "K", ctrlKey: false, metaKey: true })).toBe(true);
    expect(isShortcutForSearch({ key: "r", ctrlKey: true, metaKey: false })).toBe(false);
    expect(isShortcutForReply({ key: "r", ctrlKey: true, metaKey: false })).toBe(true);
    expect(isShortcutForReply({ key: "k", ctrlKey: false, metaKey: true })).toBe(false);
  });

  it("normalizes persisted chat appearance values safely", () => {
    expect(normalizeChatMode("soft")).toBe("soft");
    expect(normalizeChatMode("invalid")).toBe("dark");
    expect(normalizeChatAccent("#0f766e")).toBe("#0f766e");
    expect(normalizeChatAccent("javascript:alert(1)")).toBe(DEFAULT_CHAT_ACCENT);
    expect(normalizeChatAccent(null)).toBe(DEFAULT_CHAT_ACCENT);
  });

  it("normalizes voice languages and creates safe export filenames", () => {
    expect(normalizeVoiceLanguage("en")).toBe("en");
    expect(normalizeVoiceLanguage("xx")).toBe(DEFAULT_VOICE_LANGUAGE);
    expect(normalizeVoiceLanguage(null)).toBe(DEFAULT_VOICE_LANGUAGE);
    expect(getExportFileName("txt", "ملخص / محادثة: اليوم؟")).toMatch(/\.txt$/);
    expect(getExportFileName("pdf", "ملخص / محادثة: اليوم؟")).toMatch(/\.pdf$/);
    expect(getExportFileName("txt", "../../unsafe")).not.toContain("/");
  });
});
