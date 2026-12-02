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
  };
  const res = { setHeader: req.setHeader };
  return { caller: appRouter.createCaller({ req, res, user: null } as never) };
}

const name = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

async function register(prefix: string, displayName: string) {
  const ctx = makeCtx();
  await ctx.caller.lamma.auth.register({ username: name(prefix), password: "secret123", displayName });
  const me = (await ctx.caller.lamma.auth.me()).user!;
  return { ...ctx, id: me.id, username: me.username };
}

describe("Lamma social: reposts and quotes", () => {
  it("toggles a repost, counts it, and notifies the author", async () => {
    const author = await register("ra", "كاتب المنشور");
    const fan = await register("rf", "معجب");
    const { postId } = await author.caller.lamma.posts.create({ text: "منشور لإعادة النشر" });

    const on = await fan.caller.lammaSocial.reposts.toggle({ postId });
    expect(on.reposted).toBe(true);
    const state = await fan.caller.lammaSocial.reposts.state({ postIds: [postId] });
    expect(state.counts[postId]).toBe(1);
    expect(state.repostedIds).toEqual([postId]);

    const notifications = await author.caller.lamma.notifications.list({ limit: 10 });
    expect(notifications.items.some(n => n.postId === postId && n.actor.id === fan.id)).toBe(true);

    const off = await fan.caller.lammaSocial.reposts.toggle({ postId });
    expect(off.reposted).toBe(false);
    expect((await fan.caller.lammaSocial.reposts.state({ postIds: [postId] })).counts[postId]).toBe(0);
  });

  it("stores a quote once per user and lists it", async () => {
    const author = await register("qa", "صاحب الأصل");
    const fan = await register("qf", "مقتبِس");
    const { postId } = await author.caller.lamma.posts.create({ text: "منشور للاقتباس" });
    await fan.caller.lammaSocial.reposts.quote({ postId, text: "رأي أول" });
    await fan.caller.lammaSocial.reposts.quote({ postId, text: "رأي معدّل" });
    const quotes = await author.caller.lammaSocial.reposts.quotes({ postId });
    expect(quotes.quotes).toHaveLength(1);
    expect(quotes.quotes[0].text).toBe("رأي معدّل");
    expect((await fan.caller.lammaSocial.reposts.state({ postIds: [postId] })).counts[postId]).toBe(1);
  });

  it("rejects reposting your own post, a missing post, and guests", async () => {
    const author = await register("rs", "صاحب المنشور");
    const { postId } = await author.caller.lamma.posts.create({ text: "منشوري" });
    await expect(author.caller.lammaSocial.reposts.toggle({ postId })).rejects.toThrow();
    await expect(author.caller.lammaSocial.reposts.toggle({ postId: 2_000_000_000 })).rejects.toThrow();
    await expect(makeCtx().caller.lammaSocial.reposts.toggle({ postId })).rejects.toThrow();
  });
});

describe("Lamma social: communities", () => {
  it("creates a community, joins, posts inside it, and blocks non-members from posting", async () => {
    const owner = await register("co", "مؤسس المجتمع");
    const member = await register("cm", "عضو");
    const outsider = await register("cx", "غير عضو");

    const created = await owner.caller.lammaSocial.communities.create({ name: name("مجتمع"), category: "tech", description: "نقاشات تقنية" });
    const info = await member.caller.lammaSocial.communities.get({ slug: created.slug });
    expect(info.joined).toBe(false);
    expect(info.community.membersCount).toBe(1);

    expect((await member.caller.lammaSocial.communities.toggleMembership({ communityId: created.id })).joined).toBe(true);
    const { postId } = await member.caller.lammaSocial.communities.createPost({ communityId: created.id, text: "أول منشور في المجتمع #تقنية" });
    await expect(outsider.caller.lammaSocial.communities.createPost({ communityId: created.id, text: "دخيل" })).rejects.toThrow();

    const posts = await outsider.caller.lammaSocial.communities.posts({ slug: created.slug });
    expect(posts.items.map(i => i.post.id)).toEqual([postId]);

    const after = await owner.caller.lammaSocial.communities.get({ slug: created.slug });
    expect(after.community.membersCount).toBe(2);
    expect(after.community.postsCount).toBe(1);
    expect(after.role).toBe("owner");

    await expect(owner.caller.lammaSocial.communities.toggleMembership({ communityId: created.id })).rejects.toThrow();
    expect((await member.caller.lammaSocial.communities.toggleMembership({ communityId: created.id })).joined).toBe(false);
    const mine = await member.caller.lammaSocial.communities.list({ mine: true });
    expect(mine.communities.some(c => c.id === created.id)).toBe(false);
  });

  it("rejects a duplicate custom slug", async () => {
    const owner = await register("cs", "مالك");
    const slug = `t-${Math.random().toString(36).slice(2, 10)}`;
    await owner.caller.lammaSocial.communities.create({ name: name("الأول"), category: "other", slug });
    await expect(owner.caller.lammaSocial.communities.create({ name: name("الثاني"), category: "other", slug })).rejects.toThrow();
  });
});

describe("Lamma social: feed, explore and dashboard", () => {
  it("surfaces followed authors with a reason and hides blocked users", async () => {
    const viewer = await register("fv", "المشاهد");
    const followed = await register("ff", "متابَع");
    const blocked = await register("fb", "محظور");
    const a = await followed.caller.lamma.posts.create({ text: "منشور من متابَع" });
    const b = await blocked.caller.lamma.posts.create({ text: "منشور من محظور" });
    await viewer.caller.lamma.follows.toggle({ followingId: followed.id });
    await viewer.caller.lamma.blocks.block({ userId: blocked.id });

    const feed = await viewer.caller.lammaSocial.feed.list({ mode: "following", limit: 40 });
    const item = feed.items.find(i => i.post.id === a.postId);
    expect(item?.reason).toBe("following");
    expect(feed.items.some(i => i.post.id === b.postId)).toBe(false);

    const forYou = await viewer.caller.lammaSocial.feed.list({ mode: "foryou", limit: 40 });
    expect(forYou.items.some(i => i.post.id === b.postId)).toBe(false);
    expect(forYou.personalized).toBe(true);
  });

  it("serves trending, digest and suggestions to guests without errors", async () => {
    const guest = makeCtx();
    const trending = await guest.caller.lammaSocial.explore.trending({ range: "week" });
    expect(Array.isArray(trending.tags)).toBe(true);
    const digest = await guest.caller.lammaSocial.explore.digest();
    expect(digest.postsCount).toBeGreaterThanOrEqual(0);
    const people = await guest.caller.lammaSocial.explore.suggestedUsers({ limit: 5 });
    expect(people.users.length).toBeLessThanOrEqual(5);
  });

  it("computes dashboard stats and unlocks the first-post achievement", async () => {
    const user = await register("du", "صاحب اللوحة");
    const before = await user.caller.lammaSocial.me.dashboard();
    expect(before.stats.posts).toBe(0);
    expect(before.achievements.find(a => a.id === "first-post")?.unlocked).toBe(false);
    await user.caller.lamma.posts.create({ text: "أول منشور" });
    const after = await user.caller.lammaSocial.me.dashboard();
    expect(after.stats.posts).toBe(1);
    expect(after.achievements.find(a => a.id === "first-post")?.unlocked).toBe(true);
    expect(after.level.points).toBeGreaterThanOrEqual(10);
    await expect(makeCtx().caller.lammaSocial.me.dashboard()).rejects.toThrow();
  });

  it("hides another member's email from the public profile", async () => {
    const owner = makeCtx();
    const email = `${name("mail")}@example.com`;
    await owner.caller.lamma.auth.register({ username: name("pe"), password: "secret123", displayName: "صاحب بريد", email });
    const ownerId = (await owner.caller.lamma.auth.me()).user!.id;
    const stranger = await register("ps", "غريب");
    expect((await stranger.caller.lamma.users.profile({ userId: ownerId })).user.email).toBeNull();
    expect((await owner.caller.lamma.users.profile({ userId: ownerId })).user.email).toBe(email);
  });
});
