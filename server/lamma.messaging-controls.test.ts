import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";

process.env.CPLUS_RATE_LIMIT_BYPASS = "1";

function makeCtx() {
  const headers: Record<string, string> = {};
  const req = {
    headers,
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    setHeader: (name: string, value: string) => {
      if (name === "Set-Cookie") headers.cookie = value;
    },
    getCookieHeader: () => headers.cookie ?? "",
  };
  const res = { setHeader: req.setHeader };
  return { caller: appRouter.createCaller({ req, res, user: null } as never) };
}

const unique = (prefix: string) => `${prefix.slice(0, 12)}_${Date.now().toString(36).slice(-5)}_${Math.random().toString(36).slice(2, 6)}`;

describe("Lamma messaging controls", () => {
  it("persists a voice message with a managed relative storage URL", async () => {
    const sender = makeCtx();
    const recipient = makeCtx();
    await sender.caller.lamma.auth.register({ username: unique("audio_sender"), password: "secret123", displayName: "مرسل الصوت" });
    await recipient.caller.lamma.auth.register({ username: unique("audio_recipient"), password: "secret123", displayName: "مستلم الصوت" });
    const recipientId = (await recipient.caller.lamma.auth.me()).user!.id;

    const sent = await sender.caller.lamma.messages.send({
      receiverId: recipientId,
      mediaType: "audio",
      mediaUrl: "/media/lamma/voice-regression.webm",
      mediaMeta: { mimeType: "audio/webm", durationMs: 1200 },
    });
    expect(sent.messageId).toBeGreaterThan(0);
    const thread = await recipient.caller.lamma.messages.thread({ peerId: (await sender.caller.lamma.auth.me()).user!.id });
    const audio = thread.messages.find(message => message.id === sent.messageId) as any;
    expect(audio.mediaType).toBe("audio");
    expect(audio.mediaUrl).toBe("/media/lamma/voice-regression.webm");
  });

  it("searches, edits, and softly hides messages without deleting their conversation row", async () => {
    const sender = makeCtx();
    const recipient = makeCtx();
    await sender.caller.lamma.auth.register({ username: unique("search_sender"), password: "secret123", displayName: "مرسل البحث" });
    await recipient.caller.lamma.auth.register({ username: unique("search_recipient"), password: "secret123", displayName: "مستلم البحث" });
    const senderId = (await sender.caller.lamma.auth.me()).user!.id;
    const recipientId = (await recipient.caller.lamma.auth.me()).user!.id;
    const sent = await sender.caller.lamma.messages.send({ receiverId: recipientId, text: "نص قديم قابل للتعديل" });

    const before = await recipient.caller.lamma.messages.search({ peerId: senderId, query: "قديم" });
    expect(before.items.some(message => message.id === sent.messageId)).toBe(true);
    await sender.caller.lamma.messages.edit({ messageId: sent.messageId, text: "نص جديد محفوظ" });
    const after = await recipient.caller.lamma.messages.search({ peerId: senderId, query: "جديد" });
    expect(after.items.some(message => message.id === sent.messageId)).toBe(true);

    await sender.caller.lamma.messages.hide({ messageId: sent.messageId });
    const hidden = await recipient.caller.lamma.messages.thread({ peerId: senderId });
    expect(hidden.messages.some(message => message.id === sent.messageId)).toBe(false);
  });

  it("filters pinned content by creator and target type while sorting by date", async () => {
    const owner = makeCtx();
    const member = makeCtx();
    await owner.caller.lamma.auth.register({ username: unique("filter_owner"), password: "secret123", displayName: "منشئ الفلتر" });
    await member.caller.lamma.auth.register({ username: unique("filter_member"), password: "secret123", displayName: "عضو الفلتر" });
    const memberId = (await member.caller.lamma.auth.me()).user!.id;
    const ownerId = (await owner.caller.lamma.auth.me()).user!.id;
    const group = await owner.caller.lamma.messages.createGroup({ name: "اختبار فلاتر التثبيت", userIds: [memberId] });
    const message = await owner.caller.lamma.messages.send({ groupId: group.groupId, text: "رسالة للفلترة" });
    await owner.caller.lamma.messages.togglePin({ groupId: group.groupId, targetType: "message", targetId: message.messageId });
    const filtered = await owner.caller.lamma.messages.pins({ groupId: group.groupId, creatorId: ownerId, targetType: "message", sortBy: "creator", sortOrder: "asc" });
    expect(filtered.items).toHaveLength(1);
    expect(filtered.items[0]?.pinnedBy).toBe(ownerId);
    expect(filtered.items[0]?.targetType).toBe("message");
  });

  it("allows a group admin to pin a message and exposes the pin to members", async () => {
    const owner = makeCtx();
    const member = makeCtx();
    await owner.caller.lamma.auth.register({ username: unique("pin_owner"), password: "secret123", displayName: "مسؤول التثبيت" });
    await member.caller.lamma.auth.register({ username: unique("pin_member"), password: "secret123", displayName: "عضو التثبيت" });
    const memberId = (await member.caller.lamma.auth.me()).user!.id;
    const group = await owner.caller.lamma.messages.createGroup({ name: "اختبار التثبيت", userIds: [memberId] });
    const message = await owner.caller.lamma.messages.send({ groupId: group.groupId, text: "معلومة مهمة مثبتة" });

    const result = await owner.caller.lamma.messages.togglePin({ groupId: group.groupId, targetType: "message", targetId: message.messageId });
    expect(result.pinned).toBe(true);
    const pins = await member.caller.lamma.messages.pins({ groupId: group.groupId });
    expect(pins.items.some(pin => pin.targetId === message.messageId && pin.targetType === "message")).toBe(true);
  });

  it("rejects translation for non-text media without invoking the model", async () => {
    const sender = makeCtx();
    const recipient = makeCtx();
    await sender.caller.lamma.auth.register({ username: unique("translate_sender"), password: "secret123", displayName: "مرسل الترجمة" });
    await recipient.caller.lamma.auth.register({ username: unique("translate_recipient"), password: "secret123", displayName: "مستلم الترجمة" });
    const recipientId = (await recipient.caller.lamma.auth.me()).user!.id;
    const audio = await sender.caller.lamma.messages.send({ receiverId: recipientId, mediaType: "audio", mediaUrl: "/media/lamma/translation-guard.webm" });

    await expect(sender.caller.lamma.messages.translateMessage({ messageId: audio.messageId, targetLanguage: "English" })).rejects.toThrow("الترجمة متاحة للرسائل النصية فقط");
  });

  it("keeps smart-reply suggestions private to conversation members", async () => {
    const sender = makeCtx();
    const recipient = makeCtx();
    const outsider = makeCtx();
    await sender.caller.lamma.auth.register({ username: unique("reply_sender"), password: "secret123", displayName: "مرسل الرد" });
    await recipient.caller.lamma.auth.register({ username: unique("reply_recipient"), password: "secret123", displayName: "مستلم الرد" });
    await outsider.caller.lamma.auth.register({ username: unique("reply_outsider"), password: "secret123", displayName: "مستخدم خارجي" });
    const recipientId = (await recipient.caller.lamma.auth.me()).user!.id;
    const sent = await sender.caller.lamma.messages.send({ receiverId: recipientId, text: "هل نبدأ الاجتماع الآن؟" });

    await expect(outsider.caller.lamma.messages.suggestReplies({ messageId: sent.messageId })).rejects.toThrow("لا يمكنك اقتراح رد لهذه الرسالة");
  });

  it("marks pinned content read for one member and keeps the acknowledgement idempotent", async () => {
    const owner = makeCtx();
    const member = makeCtx();
    await owner.caller.lamma.auth.register({ username: unique("unread_owner"), password: "secret123", displayName: "مالك المثبت" });
    await member.caller.lamma.auth.register({ username: unique("unread_member"), password: "secret123", displayName: "قارئ المثبت" });
    const memberId = (await member.caller.lamma.auth.me()).user!.id;
    const group = await owner.caller.lamma.messages.createGroup({ name: "اختبار غير المقروء", userIds: [memberId] });
    const message = await owner.caller.lamma.messages.send({ groupId: group.groupId, text: "مثبت غير مقروء" });
    await owner.caller.lamma.messages.togglePin({ groupId: group.groupId, targetType: "message", targetId: message.messageId });

    const before = await member.caller.lamma.messages.pins({ groupId: group.groupId });
    expect(before.unreadCount).toBe(1);
    const pinId = before.items[0]!.id;
    await member.caller.lamma.messages.markPinRead({ groupId: group.groupId, pinId });
    await member.caller.lamma.messages.markPinRead({ groupId: group.groupId, pinId });
    const after = await member.caller.lamma.messages.pins({ groupId: group.groupId });
    expect(after.unreadCount).toBe(0);
    expect(after.items[0]?.unread).toBe(false);
  });
});
