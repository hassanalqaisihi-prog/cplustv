import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";

process.env.CPLUS_RATE_LIMIT_BYPASS = "1";

function makeCtx() {
  const headers: Record<string, string> = {};
  const resHeaders: string[] = [];
  const req = {
    headers,
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    setHeader: (name: string, value: string) => {
      resHeaders.push(`${name}: ${value}`);
      if (name === "Set-Cookie") headers.cookie = value;
    },
    getCookieHeader: () => headers.cookie ?? "",
  };
  const res = { setHeader: req.setHeader };
  return { caller: appRouter.createCaller({ req, res, user: null } as never) };
}

const name = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

describe("Lamma group engagement", () => {
  it("creates a poll, allows a member to vote once, and stores a reaction", async () => {
    const owner = makeCtx();
    const member = makeCtx();
    await owner.caller.lamma.auth.register({ username: name("po"), password: "secret123", displayName: "منشئ المجموعة" });
    await member.caller.lamma.auth.register({ username: name("pm"), password: "secret123", displayName: "عضو المجموعة" });
    const memberId = (await member.caller.lamma.auth.me()).user!.id;
    const group = await owner.caller.lamma.messages.createGroup({ name: "استطلاع اختباري", userIds: [memberId] });
    const created = await owner.caller.lamma.messages.createPoll({ groupId: group.groupId, question: "ما اللون المفضل؟", options: ["الأزرق", "الذهبي"] });
    expect(created.options).toEqual(["الأزرق", "الذهبي"]);

    const firstVote = await member.caller.lamma.messages.votePoll({ pollId: created.pollId, optionIndex: 0 });
    expect(firstVote.optionIndex).toBe(0);
    const changedVote = await member.caller.lamma.messages.votePoll({ pollId: created.pollId, optionIndex: 1 });
    expect(changedVote.optionIndex).toBe(1);

    const reaction = await member.caller.lamma.messages.addReaction({ messageId: created.messageId, emoji: "🔥" });
    expect(reaction.emoji).toBe("🔥");
    const thread = await member.caller.lamma.messages.groupThread({ groupId: group.groupId });
    const pollMessage = thread.messages.find(message => message.id === created.messageId) as any;
    expect(pollMessage.poll.myVote).toBe(1);
    expect(pollMessage.poll.counts).toEqual([0, 1]);
    expect(pollMessage.reactions).toEqual([{ emoji: "🔥", count: 1, reacted: true }]);
  });

  it("rejects poll creation by a non-member", async () => {
    const owner = makeCtx();
    const outsider = makeCtx();
    await owner.caller.lamma.auth.register({ username: name("po2"), password: "secret123", displayName: "المالك" });
    await outsider.caller.lamma.auth.register({ username: name("px"), password: "secret123", displayName: "زائر" });
    const group = await owner.caller.lamma.messages.createGroup({ name: "مجموعة خاصة", userIds: [] });
    await expect(outsider.caller.lamma.messages.createPoll({ groupId: group.groupId, question: "سؤال", options: ["نعم", "لا"] })).rejects.toThrow();
  });
});

  it("stores a quoted reply and lists active and historical group polls", async () => {
    const owner = makeCtx();
    const member = makeCtx();
    await owner.caller.lamma.auth.register({ username: name("qr"), password: "secret123", displayName: "صاحب الرد" });
    await member.caller.lamma.auth.register({ username: name("qm"), password: "secret123", displayName: "عضو الرد" });
    const memberId = (await member.caller.lamma.auth.me()).user!.id;
    const group = await owner.caller.lamma.messages.createGroup({ name: "ردود واختبارات", userIds: [memberId] });
    const original = await owner.caller.lamma.messages.send({ groupId: group.groupId, text: "رسالة أصلية" });
    const reply = await member.caller.lamma.messages.send({ groupId: group.groupId, text: "هذا رد مقتبس", replyToMessageId: original.messageId });
    expect(reply.messageId).toBeGreaterThan(0);

    const thread = await member.caller.lamma.messages.groupThread({ groupId: group.groupId });
    const replyMessage = thread.messages.find(message => message.id === reply.messageId) as any;
    expect(replyMessage.replyToMessageId).toBe(original.messageId);

    const poll = await owner.caller.lamma.messages.createPoll({ groupId: group.groupId, question: "هل يعمل التبويب؟", options: ["نعم", "بالتأكيد"] });
    const listed = await member.caller.lamma.messages.listGroupPolls({ groupId: group.groupId });
    expect(listed.some(item => item.id === poll.pollId)).toBe(true);
  });
