import { describe, it, expect, beforeEach } from "vitest";
import { appRouter } from "./routers";
import { sql, and, eq } from "drizzle-orm";
import { lammaMessages } from "../drizzle/schema";

// Set the rate-limit bypass so tests are never blocked.
process.env.CPLUS_RATE_LIMIT_BYPASS = "1";

/** Mock a tRPC context carrying a raw HTTP-like request. */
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
  const ctx = { req, res: { setHeader: req.setHeader }, user: null } as unknown as Parameters<typeof appRouter.createCaller>[0];
  return { caller: appRouter.createCaller(ctx), resHeaders };
}

function randomName(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

describe("lamma social section", () => {
  let alice: ReturnType<typeof makeCtx>;
  let bob: ReturnType<typeof makeCtx>;
  let aliceToken: string;
  let postId: number;

  beforeEach(() => {
    alice = makeCtx();
    bob = makeCtx();
    aliceToken = "";
    postId = 0;
  });

  it("registers a user and starts a session", async () => {
    const username = randomName("lm_user");
    const res = await alice.caller.lamma.auth.register({
      username,
      password: "secret123",
      displayName: "آلاء",
      email: `${username}@example.com`,
    });
    expect(res.user.username).toBe(username);
    expect(alice.resHeaders.some(h => h.includes("__Host-lamma_session=") && h.includes("Max-Age="))).toBe(true);
  });

  it("rejects duplicate usernames", async () => {
    const username = randomName("lm_dup");
    await alice.caller.lamma.auth.register({ username, password: "secret123", displayName: "AA" });
    await expect(
      bob.caller.lamma.auth.register({ username, password: "secret456", displayName: "BB" }),
    ).rejects.toThrow();
  });

  it("logs in with correct password and rejects wrong password", async () => {
    const username = randomName("lm_login");
    await alice.caller.lamma.auth.register({ username, password: "secret123", displayName: "AA" });
    const res = await bob.caller.lamma.auth.me();
    expect(res.user).toBeNull();
    // wrong password
    await expect(
      bob.caller.lamma.auth.login({ username, password: "wrong" }),
    ).rejects.toThrow();
    // correct password
    const ok = await bob.caller.lamma.auth.login({ username, password: "secret123" });
    expect(ok.user.username).toBe(username);
  });

  it("creates, lists, likes, comments and deletes a post", async () => {
    const u = randomName("lm_post");
    await alice.caller.lamma.auth.register({ username: u, password: "secret123", displayName: "Alice" });
    void u;
    const created = await alice.caller.lamma.posts.create({ text: "مرحبًا في لمة", imageUrl: null });
    postId = created.postId;
    expect(postId).toBeGreaterThan(0);

    const list = await bob.caller.lamma.posts.list({});
    expect(list.items.some(i => i.post.id === postId)).toBe(true);

    const like = await alice.caller.lamma.likes.toggle({ postId });
    expect(like.liked).toBe(true);
    expect(like.likesCount).toBe(1);

    const comment = await alice.caller.lamma.comments.create({ postId, text: "تعليق تجريبي" });
    expect(comment.commentId).toBeGreaterThan(0);

    const commentsRes = await bob.caller.lamma.comments.list({ postId });
    expect(commentsRes.items.some(c => c.comment.text === "تعليق تجريبي")).toBe(true);

    const del = await alice.caller.lamma.posts.delete({ postId });
    expect(del.success).toBe(true);
  });

  it("blocks unauthenticated actions", async () => {
    await expect(
      bob.caller.lamma.posts.create({ text: "بدون حساب", imageUrl: null }),
    ).rejects.toThrow();
    await expect(
      bob.caller.lamma.likes.toggle({ postId: 1 }),
    ).rejects.toThrow();
  });

  it("follows, toggles follow and reports stats", async () => {
    const a = randomName("lm_a");
    const b = randomName("lm_b");
    await alice.caller.lamma.auth.register({ username: a, password: "secret123", displayName: "Alice A" });
    const aliceId = (await alice.caller.lamma.auth.me()).user!.id;
    await bob.caller.lamma.auth.register({ username: b, password: "secret123", displayName: "Bob B" });
    const bobId = (await bob.caller.lamma.auth.me()).user!.id;

    const follow = await alice.caller.lamma.follows.toggle({ followingId: bobId });
    expect(follow.followed).toBe(true);
    const unfollow = await alice.caller.lamma.follows.toggle({ followingId: bobId });
    expect(unfollow.followed).toBe(false);

    const stats = await alice.caller.lamma.follows.stats({ userIds: [bobId] });
    expect(stats.stats[bobId].followers).toBe(0);

    void aliceId;
  });

  it("lists followers and following with followedByMe and supports unfollow from the lists", async () => {
    const a = randomName("lm_fl_a");
    const b = randomName("lm_fl_b");
    await alice.caller.lamma.auth.register({ username: a, password: "secret123", displayName: "Alice FL" });
    const aliceId = (await alice.caller.lamma.auth.me()).user!.id;
    await bob.caller.lamma.auth.register({ username: b, password: "secret123", displayName: "Bob FL" });
    const bobId = (await bob.caller.lamma.auth.me()).user!.id;

    // Bob يتابع Alice
    const follow = await bob.caller.lamma.follows.toggle({ followingId: aliceId });
    expect(follow.followed).toBe(true);

    // قائمة متابعي Alice يجب أن تحتوي Bob مع بياناته وfollowedByMe خاطئ لأن Alice لا تتابعه
    const followersList = await bob.caller.lamma.follows.followersList({ userId: aliceId });
    const bobInList = followersList.followers.find(f => f.id === bobId);
    expect(bobInList, "bob not in alice followers list").toBeTruthy();
    expect(bobInList!.username).toBe(b);
    expect(bobInList!.displayName).toBe("Bob FL");
    expect(bobInList!.followedByMe).toBe(false);

    // قائمة غير مسجل الدخول: عامة ولا يوجد followedByMe صحيح
    const anon = await alice.caller.lamma.follows.followersList({ userId: aliceId });
    expect(anon.followers.some(f => f.id === bobId)).toBe(true);

    // قائمة يتابع: بعد أن تتابع Alice حساب Bob يظهر فيها
    const before = await alice.caller.lamma.follows.followingList();
    expect(before.following.find(f => f.id === bobId)).toBeUndefined();
    await alice.caller.lamma.follows.toggle({ followingId: bobId });
    const after = await alice.caller.lamma.follows.followingList();
    const aliceFollowingBob = after.following.find(f => f.id === bobId);
    expect(aliceFollowingBob, "alice following bob missing").toBeTruthy();
    expect(aliceFollowingBob!.followedByMe).toBe(true);
    expect(aliceFollowingBob!.verified).not.toBeUndefined();

    // إلغاء المتابعة من داخل القائمة (unfollow)
    const unfollow = await alice.caller.lamma.follows.toggle({ followingId: bobId });
    expect(unfollow.followed).toBe(false);
    const afterUnfollow = await alice.caller.lamma.follows.followingList();
    expect(afterUnfollow.following.find(f => f.id === bobId)).toBeUndefined();
  });

  it("saves and unsaves a post", async () => {
    const u = randomName("lm_save");
    await alice.caller.lamma.auth.register({ username: u, password: "secret123", displayName: "Alice S" });
    const created = await alice.caller.lamma.posts.create({ text: "منشور للحفظ", imageUrl: null });
    const save = await alice.caller.lamma.saves.toggle({ postId: created.postId });
    expect(save.saved).toBe(true);
    const unsave = await alice.caller.lamma.saves.toggle({ postId: created.postId });
    expect(unsave.saved).toBe(false);
  });

  it("uploads an image via posts.uploadImage", async () => {
    const u = randomName("lm_img");
    await alice.caller.lamma.auth.register({ username: u, password: "secret123", displayName: "Alice I" });
    // 1x1 white PNG (28 bytes after base64 ≈ 68 chars)
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
    const res = await alice.caller.lamma.posts.uploadMedia({ base64: png.split(",")[1], mimeType: "image/png" });
    expect(res.url.length).toBeGreaterThan(10);
    expect(res.url).toContain("lamma");
  });

  it("searches users and reads a profile", async () => {
    const u = randomName("lm_find");
    await alice.caller.lamma.auth.register({ username: u, password: "secret123", displayName: "البحث عني الآن" });
    const aliceId = (await alice.caller.lamma.auth.me()).user!.id;
    expect(aliceId).toBeGreaterThan(0);
    // DisplayName العربية يتطابق عليها الكثير من المستخدمين القدامى (نفس الاسم في اختبارات متكررة)
    // وlimit(20) يحجب المستخدم الجديد الأحدث — نبحث بالـusername الفريد.
    const search = await bob.caller.lamma.users.search({ q: u });
    expect(search.users.some(x => x.id === aliceId)).toBe(true);
    const profile = await bob.caller.lamma.users.profile({ userId: aliceId });
    expect(profile.user.username).toBe(u);
  });

  it("archives, unarchives, updates a post and views edit history", async () => {
    const u = randomName("lm_arc");
    await alice.caller.lamma.auth.register({ username: u, password: "secret123", displayName: "Alice Archive" });
    const created = await alice.caller.lamma.posts.create({ text: "Original Text", imageUrl: null });
    const pid = created.postId;

    // Update post
    await alice.caller.lamma.posts.update({ postId: pid, text: "Updated Text", imageUrl: null });

    // Check history
    const history = await alice.caller.lamma.posts.getEdits({ postId: pid });
    expect(history.edits.length).toBe(1);
    expect(history.edits[0].oldText).toBe("Original Text");

    // Archive post
    await alice.caller.lamma.posts.archive({ postId: pid });
    const listAfterArchive = await bob.caller.lamma.posts.list({});
    expect(listAfterArchive.items.some(i => i.post.id === pid)).toBe(false);

    // Unarchive post
    await alice.caller.lamma.posts.unarchive({ postId: pid });
    const listAfterUnarchive = await bob.caller.lamma.posts.list({});
    expect(listAfterUnarchive.items.some(i => i.post.id === pid)).toBe(true);
  });

  it("performs bulk delete on posts and comments", async () => {
    const u = randomName("blk");
    await alice.caller.lamma.auth.register({ username: u, password: "password", displayName: "User" });
    const p1 = await alice.caller.lamma.posts.create({ text: "Post 1", imageUrl: null });
    const p2 = await alice.caller.lamma.posts.create({ text: "Post 2", imageUrl: null });
    const c1 = await alice.caller.lamma.comments.create({ postId: p1.postId, text: "Comment 1" });
    const c2 = await alice.caller.lamma.comments.create({ postId: p1.postId, text: "Comment 2" });

    // Bulk delete posts using ownerCaller (admin context)
    const bulkPosts = await ownerCaller.lamma.admin.bulkDeletePosts({ postIds: [p1.postId, p2.postId] });
    expect(bulkPosts.success).toBe(true);
    const postList = await bob.caller.lamma.posts.list({});
    expect(postList.items.some(i => i.post.id === p1.postId || i.post.id === p2.postId)).toBe(false);

    // Bulk delete comments using ownerCaller (admin context)
    const bulkComments = await ownerCaller.lamma.admin.bulkDeleteComments({ commentIds: [c1.commentId, c2.commentId] });
    expect(bulkComments.success).toBe(true);
    const commentListRes = await bob.caller.lamma.comments.list({ postId: p1.postId });
    expect(commentListRes.items.some(c => c.comment.id === c1.commentId || c.comment.id === c2.commentId)).toBe(false);
  });
});

describe("lamma messaging & notifications", () => {
  let alice: ReturnType<typeof makeCtx>;
  let bob: ReturnType<typeof makeCtx>;
  let aliceId: number;
  let bobId: number;
  let postId: number;

  beforeEach(() => {
    alice = makeCtx();
    bob = makeCtx();
  });

  it("sends a message and lists conversations", async () => {
    await alice.caller.lamma.auth.register({ username: randomName("lm_ma"), password: "secret123", displayName: "Alice M" });
    aliceId = (await alice.caller.lamma.auth.me()).user!.id;
    await bob.caller.lamma.auth.register({ username: randomName("lm_mb"), password: "secret123", displayName: "Bob M" });
    bobId = (await bob.caller.lamma.auth.me()).user!.id;

    const sent = await alice.caller.lamma.messages.send({ receiverId: bobId, text: "أهلاً" });
    expect(sent.messageId).toBeGreaterThan(0);

    const convoBob = await bob.caller.lamma.messages.conversations();
    expect(convoBob.conversations.some(c => c.peerId === aliceId && c.unreadCount > 0)).toBe(true);

    const convoAlice = await alice.caller.lamma.messages.conversations();
    expect(convoAlice.conversations.some(c => c.peerId === bobId && c.unreadCount === 0)).toBe(true);
  });

  it("reads a thread and marks messages as read", async () => {
    await alice.caller.lamma.auth.register({ username: randomName("lm_ta"), password: "secret123", displayName: "Alice T" });
    aliceId = (await alice.caller.lamma.auth.me()).user!.id;
    await bob.caller.lamma.auth.register({ username: randomName("lm_tb"), password: "secret123", displayName: "Bob T" });
    bobId = (await bob.caller.lamma.auth.me()).user!.id;

    await alice.caller.lamma.messages.send({ receiverId: bobId, text: "رسالة 1" });
    await bob.caller.lamma.messages.send({ receiverId: aliceId, text: "رد" });

    const thread = await alice.caller.lamma.messages.thread({ peerId: bobId });
    expect(thread.messages.length).toBe(2);
    expect(thread.peer.id).toBe(bobId);

    // Verify directly in DB that the incoming message (bob's reply) was marked read
    const { getDb } = await import("./db");
    const d = await getDb();
    const remaining = await d
      .select()
      .from(lammaMessages)
      .where(and(eq(lammaMessages.senderId, bobId), eq(lammaMessages.receiverId, aliceId), sql`(${lammaMessages.readAt} IS NULL)`));
    expect(remaining.length, "unread messages still in DB after thread read").toBe(0);

    // After bob reads his own thread, alice's message is also marked read for him
    await bob.caller.lamma.messages.thread({ peerId: aliceId });
    const convo = await bob.caller.lamma.messages.conversations();
    const aliceConvo = convo.conversations.find(c => c.peerId === aliceId);
    expect(aliceConvo?.unreadCount).toBe(0);
  });

  it("blocks self-messaging and messaging missing users", async () => {
    await alice.caller.lamma.auth.register({ username: randomName("lm_sa"), password: "secret123", displayName: "Alice S" });
    aliceId = (await alice.caller.lamma.auth.me()).user!.id;
    await expect(alice.caller.lamma.messages.send({ receiverId: aliceId, text: "لنفسي" })).rejects.toThrow();
    await expect(alice.caller.lamma.messages.thread({ peerId: aliceId })).rejects.toThrow();
    await expect(alice.caller.lamma.messages.send({ receiverId: 9999999, text: "x" })).rejects.toThrow();
  });

  it("creates notifications on like/comment/follow and lists them with unread count", async () => {
    await alice.caller.lamma.auth.register({ username: randomName("lm_na"), password: "secret123", displayName: "Alice N" });
    aliceId = (await alice.caller.lamma.auth.me()).user!.id;
    const created = await alice.caller.lamma.posts.create({ text: "منشور إشعار", imageUrl: null });
    postId = created.postId;

    await bob.caller.lamma.auth.register({ username: randomName("lm_nb"), password: "secret123", displayName: "Bob N" });
    bobId = (await bob.caller.lamma.auth.me()).user!.id;

    await bob.caller.lamma.likes.toggle({ postId });
    await bob.caller.lamma.comments.create({ postId, text: "تعليق" });
    await bob.caller.lamma.follows.toggle({ followingId: aliceId });

    const beforeRead = await alice.caller.lamma.notifications.list({});
    expect(beforeRead.items.length).toBe(3);
    const count = await alice.caller.lamma.notifications.unreadCount();
    expect(count.unread).toBe(3);

    const marked = await alice.caller.lamma.notifications.markAllRead();
    expect(marked.success).toBe(true);
    const afterRead = await alice.caller.lamma.notifications.unreadCount();
    expect(afterRead.unread).toBe(0);

    // message notification
    await bob.caller.lamma.messages.send({ receiverId: aliceId, text: "رسالة لإشعار" });
    const msgs = await alice.caller.lamma.notifications.list({});
    expect(msgs.items.some(n => n.type === "message")).toBe(true);

    // mention notification
    const aliceUser = await alice.caller.lamma.auth.me();
    await bob.caller.lamma.posts.create({ text: "@" + aliceUser.user!.username + " انظر لهذا المنشور", imageUrl: null });
    const mentionNotif = await alice.caller.lamma.notifications.list({});
    expect(mentionNotif.items.some(n => n.type === "mention")).toBe(true);
  });

  it("handles pinned posts and profile ordering", async () => {
    await alice.caller.lamma.auth.register({ username: randomName("lm_pin"), password: "secret123", displayName: "Alice Pin" });
    const me = await alice.caller.lamma.auth.me();
    aliceId = me.user!.id;

    const p1 = await alice.caller.lamma.posts.create({ text: "Post 1", imageUrl: null });
    const p2 = await alice.caller.lamma.posts.create({ text: "Post 2", imageUrl: null });
    const p3 = await alice.caller.lamma.posts.create({ text: "Post 3", imageUrl: null });

    // Pin p1 (oldest)
    await alice.caller.lamma.posts.togglePin({ postId: p1.postId });

    // Profile list with includePinned: true
    const profile = await alice.caller.lamma.posts.list({ userId: aliceId, includePinned: true });
    expect(profile.items[0].post.id).toBe(p1.postId);
    expect(profile.items[0].post.isPinned).toBe(true);

    // Home feed list (default) should still be chronological
    const feed = await alice.caller.lamma.posts.list({});
    expect(feed.items[0].post.id).toBeGreaterThan(feed.items[1].post.id);
  });

  it("recovers a password with a recovery code", async () => {
    const username = randomName("lm_reset");
    await alice.caller.lamma.auth.register({ username, password: "secret123", displayName: "AA", email: `${username}@example.com` });
    const req = await alice.caller.lamma.auth.requestReset({ username, email: `${username}@example.com` });
    expect(req.recoveryCode?.length).toBe(6);
    await alice.caller.lamma.auth.confirmReset({ username, recoveryCode: req.recoveryCode!, newPassword: "newsecret1" });
    const login = await bob.caller.lamma.auth.login({ username, password: "newsecret1" });
    expect(login.user.username).toBe(username);
    await expect(alice.caller.lamma.auth.login({ username, password: "secret123" })).rejects.toThrow();
  });

  it("rejects wrong email on reset request", async () => {
    const username = randomName("lm_reset2");
    await alice.caller.lamma.auth.register({ username, password: "secret123", displayName: "AA", email: `${username}@example.com` });
    const req = await bob.caller.lamma.auth.requestReset({ username, email: "wrong@example.com" });
    expect(req.recoveryCode).toBeFalsy();
  });

  it("searches posts by hashtag", async () => {
    const username = randomName("lm_hash");
    await alice.caller.lamma.auth.register({ username, password: "secret123", displayName: "AA" });
    await alice.caller.lamma.posts.create({ text: "تحية من #بغداد", image: undefined });
    const posts = await bob.caller.lamma.posts.search({ q: "#بغداد" });
    expect(posts.posts.length).toBeGreaterThan(0);
    expect(posts.posts[0].post.text).toContain("#بغداد");
  });
});

// ---- Site-owner admin: users view / ban / manage ----
// admin procedures (lamma.admin.*) use the site protectedProcedure, which injects ctx.user with role "admin".
const ownerCtx = {
  req: { headers: {}, ip: "127.0.0.1", socket: { remoteAddress: "127.0.0.1" }, setHeader: () => {}, getCookieHeader: () => "" },
  res: { setHeader: () => {} },
  user: { id: 0, name: "owner", email: "o@t.com", role: "admin" } as unknown as { id: number; name: string; email: string; role: "admin" },
};
const ownerCaller = appRouter.createCaller(ownerCtx);

describe("lamma site-owner admin", () => {
  let alice: ReturnType<typeof makeCtx>;
  beforeEach(() => { alice = makeCtx(); });

  it("adminGetAll lists all lamma users including password hashes", async () => {
    const u = randomName("lm_adm");
    const reg = await alice.caller.lamma.auth.register({
      username: u,
      password: "secret123",
      displayName: "AA",
      email: `${u}@t.com`,
    });
    const res = await ownerCaller.lamma.admin.adminGetAll();
    const user = res.users.find(x => x.id === reg.user.id);
    expect(user, "registered user not in adminGetAll").toBeTruthy();
    expect(user!.username).toBe(u);
    expect(user!.passwordHash?.length).toBeGreaterThan(0);
  });

  it("admin.banUser toggles ban status", async () => {
    const u = randomName("lm_ban");
    const reg = await alice.caller.lamma.auth.register({
      username: u,
      password: "secret123",
      displayName: "AA",
      email: `${u}@t.com`,
    });
    await ownerCaller.lamma.admin.banUser({ userId: reg.user.id });
    // profile intentionally returns NOT_FOUND for banned users; verify via adminGetAll instead.
    const list = await ownerCaller.lamma.admin.adminGetAll();
    expect(list.users.find(x => x.id === reg.user.id)?.isBanned).toBe(true);
    await ownerCaller.lamma.admin.unbanUser({ userId: reg.user.id });
    const list2 = await ownerCaller.lamma.admin.adminGetAll();
    expect(list2.users.find(x => x.id === reg.user.id)?.isBanned).toBe(false);
  });

  it("admin.adminManageUser sets verification badge", async () => {
    const u = randomName("lm_mg");
    const reg = await alice.caller.lamma.auth.register({
      username: u,
      password: "secret123",
      displayName: "AA",
      email: `${u}@t.com`,
    });
    await ownerCaller.lamma.admin.adminManageUser({ userId: reg.user.id, verified: "blue" });
    const list = await ownerCaller.lamma.admin.adminGetAll();
    expect(list.users.find(x => x.id === reg.user.id)?.verified).toBe("blue");
    await ownerCaller.lamma.admin.adminManageUser({ userId: reg.user.id, verified: "none" });
  });

  it("adminListUsers paginates and filters by search term", async () => {
    const u = randomName("lm_pg");
    const reg = await alice.caller.lamma.auth.register({
      username: u,
      password: "secret123",
      displayName: "Zara",
      email: `${u}@t.com`,
    });
    const first = await ownerCaller.lamma.admin.adminListUsers({ page: 1, perPage: 5 });
    expect(first.total).toBeGreaterThanOrEqual(1);
    expect(first.totalPages).toBeGreaterThanOrEqual(1);
    expect(first.users.find(x => x.id === reg.user.id)).toBeTruthy();
    const found = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: "Zara" });
    expect(found.users.length).toBeGreaterThan(0);
    expect(found.users.every(x => x.displayName.includes("Zara") || x.username.includes("Zara") || x.email.includes("Zara"))).toBe(true);
    const miss = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: "xyz-nope-xyz" });
    expect(miss.users.length).toBe(0);
  });

  it("adminListUsers filters by verified badge type", async () => {
    const u = randomName("lm_vf");
    const reg = await alice.caller.lamma.auth.register({
      username: u,
      password: "secret123",
      displayName: "VFilter",
      email: `${u}@t.com`,
    });
    // New users are bronze by default
    const bronze = await ownerCaller.lamma.admin.adminListUsers({ page: 1, verified: "bronze" });
    expect(bronze.users.find(x => x.id === reg.user.id)).toBeTruthy();
    const gold = await ownerCaller.lamma.admin.adminListUsers({ page: 1, verified: "gold" });
    expect(gold.users.find(x => x.id === reg.user.id)).toBeUndefined();
    const blue = await ownerCaller.lamma.admin.adminListUsers({ page: 1, verified: "blue" });
    expect(blue.users.find(x => x.id === reg.user.id)).toBeUndefined();
    // Promote to blue and re-filter
    await ownerCaller.lamma.admin.adminManageUser({ userId: reg.user.id, verified: "blue" });
    const blue2 = await ownerCaller.lamma.admin.adminListUsers({ page: 1, verified: "blue" });
    expect(blue2.users.find(x => x.id === reg.user.id)).toBeTruthy();
    const bronze2 = await ownerCaller.lamma.admin.adminListUsers({ page: 1, verified: "bronze" });
    expect(bronze2.users.find(x => x.id === reg.user.id)).toBeUndefined();
    // Combined with search
    const combined = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: "VFilter", verified: "blue" });
    expect(combined.users.find(x => x.id === reg.user.id)).toBeTruthy();
    const combinedMiss = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: "VFilter", verified: "gold" });
    expect(combinedMiss.users.find(x => x.id === reg.user.id)).toBeUndefined();
  });

  it("adminListPosts and adminListComments paginate, and deleteImage removes image only", async () => {
    const u = randomName("lm_pp");
    await alice.caller.lamma.auth.register({ username: u, password: "secret123", displayName: "BB", email: `${u}@t.com` });
    const post = await alice.caller.lamma.posts.create({ text: "unique-paginated-post" });
    await alice.caller.lamma.comments.create({ postId: post.postId, text: "unique-paginated-comment" });
    const posts = await ownerCaller.lamma.admin.adminListPosts({ page: 1 });
    expect(posts.total).toBeGreaterThanOrEqual(1);
    expect(posts.posts.some(p => p.post.id === post.postId)).toBe(true);
    const comments = await ownerCaller.lamma.admin.adminListComments({ page: 1 });
    expect(comments.total).toBeGreaterThanOrEqual(1);
    expect(comments.comments.some(c => c.comment.text === "unique-paginated-comment")).toBe(true);
    // deleteImage strips the image but keeps the post text
    await alice.caller.lamma.posts.deleteImage({ postId: post.postId });
    const list = await alice.caller.lamma.posts.list({});
    const found = list.items.find(i => i.post.id === post.postId);
    expect(found?.post.imageUrl).toBeNull();
    expect(found?.post.text).toBe("unique-paginated-post");
    // another user cannot delete the image
    const carol = makeCtx();
    await carol.caller.lamma.auth.register({ username: randomName("lm_ot"), password: "secret123", displayName: "CC", email: `${randomName("cc")}@t.com` });
    await expect(carol.caller.lamma.posts.deleteImage({ postId: post.postId })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("deleteUser follows the strict no-delete policy: bans the user and keeps all data intact", async () => {
    const u = randomName("lm_del");
    const reg = await alice.caller.lamma.auth.register({ username: u, password: "secret123", displayName: "DD", email: `${u}@t.com` });
    const post = await alice.caller.lamma.posts.create({ text: "to-be-kept" });
    await ownerCaller.lamma.admin.deleteUser({ userId: reg.user.id });
    // The account must still exist — never deleted.
    const list = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: u });
    expect(list.users.length).toBe(1);
    expect(list.users[0].isBanned).toBe(true);
    // The user's post still exists in the database (hidden from feeds while banned, never deleted).
    // adminListPosts filters by userId explicitly to bypass isBanned=false check for normal search.
    const posts = await ownerCaller.lamma.admin.adminListPosts({ page: 1, userId: reg.user.id });
    expect(posts.posts.some(p => p.post.id === post.postId)).toBe(true);
    // The user's account is preserved, but login is blocked by policy.
    const anon = makeCtx();
    await expect(anon.caller.lamma.auth.login({ username: u, password: "secret123" })).rejects.toThrow("هذا الحساب محظور");
    // Cleanup: unban.
    await ownerCaller.lamma.admin.adminBulkAction({ action: "unban" }).catch(() => {});
  });

  it("should support threaded comments and notifications", async () => {
    const u1 = randomName("lm_th1");
    const u2 = randomName("lm_th2");
    const bob = makeCtx();
    await alice.caller.lamma.auth.register({ username: u1, password: "secret123", displayName: "Alice" });
    const aliceId = (await alice.caller.lamma.auth.me()).user!.id;
    await bob.caller.lamma.auth.register({ username: u2, password: "secret123", displayName: "Bob" });
    const bobId = (await bob.caller.lamma.auth.me()).user!.id;
    
    const post = await alice.caller.lamma.posts.create({ text: "parent post" });
    
    // Top-level comment by bob
    const comment1 = await bob.caller.lamma.comments.create({ 
      postId: post.postId, 
      text: "root comment" 
    });
    
    // Verify alice (post owner) got a 'comment' notification
    const notifs1 = await alice.caller.lamma.notifications.list();
    expect(notifs1.items.some(n => n.type === "comment" && n.actor.id === bobId)).toBe(true);
    
    // Reply by alice to bob's comment
    const reply = await alice.caller.lamma.comments.create({
      postId: post.postId,
      text: "reply comment",
      parentId: comment1.commentId
    });
    
    // Verify bob (comment owner) got a 'post_reply' notification
    const notifs2 = await bob.caller.lamma.notifications.list();
    expect(notifs2.items.some(n => n.type === "post_reply" && n.actor.id === aliceId)).toBe(true);
    
    // Verify edit
    await bob.caller.lamma.comments.update({
      commentId: comment1.commentId,
      text: "edited root comment"
    });
    const commentsAfterEditRes = await bob.caller.lamma.comments.list({ postId: post.postId });
    expect(commentsAfterEditRes.items.find(c => c.comment.id === comment1.commentId)?.comment.text).toBe("edited root comment");
    
    // Verify delete
    await bob.caller.lamma.comments.delete({
      commentId: comment1.commentId
    });
    const commentsAfterDeleteRes = await bob.caller.lamma.comments.list({ postId: post.postId });
    expect(commentsAfterDeleteRes.items.find(c => c.comment.id === comment1.commentId)).toBeUndefined();
  });

  it("adminCreatePost publishes as the official gold-verified account", async () => {
    const created = await ownerCaller.lamma.admin.adminCreatePost({ text: "official-gold-post-xyz" });
    expect(created.postId).toBeGreaterThan(0);
    const profile = await ownerCaller.lamma.admin.adminListPosts({ page: 1, search: "cplus_tv" });
    const found = profile.posts.find(p => p.post.text === "official-gold-post-xyz");
    expect(found).toBeTruthy();
    const officialUsers = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: "cplus_tv" });
    const officialId = officialUsers.users.find(u => u.username === "cplus_tv")?.id;
    expect(found!.post.userId).toBe(officialId);
  });

  it("adminFollowForOfficial and adminLikeForOfficial boost official engagement", async () => {
    const post = await ownerCaller.lamma.admin.adminCreatePost({ text: "engagement-boost-xyz" });
    const fol = await ownerCaller.lamma.admin.adminFollowForOfficial({ followerCount: 5 });
    expect(fol.added).toBe(5);
    const like = await ownerCaller.lamma.admin.adminLikeForOfficial({ postId: post.postId, likeCount: 5 });
    expect(like.added).toBe(5);
    const list = await alice.caller.lamma.posts.list({});
    const boosted = list.items.find(i => i.post.id === post.postId);
    expect(boosted?.post.likesCount).toBe(5);
    const followers = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: "cplus_follower_" });
    expect(followers.users.length).toBeGreaterThanOrEqual(5);
  });

  it("adminUpdateOfficialProfile updates the official account display name, bio and avatar", async () => {
    const res = await ownerCaller.lamma.admin.adminUpdateOfficialProfile({
      displayName: "قناة سي بلس الفضائية الجديدة",
      bio: "نبذة تجريبية جديدة للحساب الرسمي",
    });
    expect(res.success).toBe(true);
    const users = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: "cplus_tv" });
    const official = users.users.find(u => u.username === "cplus_tv");
    expect(official?.displayName).toBe("قناة سي بلس الفضائية الجديدة");
    expect(official?.bio).toBe("نبذة تجريبية جديدة للحساب الرسمي");
    // Username must remain cplus_tv
    await expect(ownerCaller.lamma.admin.adminUpdateOfficialProfile({ username: "hacked_name" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    // Restore the display name for other tests
    await ownerCaller.lamma.admin.adminUpdateOfficialProfile({ displayName: "قناة سي بلس الفضائية", bio: "" }).catch(() => {});
  });

  it("adminLikeForOfficial rejects likes on non-official posts", async () => {
    const u = randomName("lm_np");
    await alice.caller.lamma.auth.register({ username: u, password: "secret123", displayName: "EE", email: `${u}@t.com` });
    const post = await alice.caller.lamma.posts.create({ text: "not-official" });
    await expect(ownerCaller.lamma.admin.adminLikeForOfficial({ postId: post.postId, likeCount: 5 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("adminBulkAction no longer supports delete: bulk deletion of users is permanently removed", async () => {
    // Strict no-delete policy: the API schema accepts only ban/unban.
    await expect(ownerCaller.lamma.admin.adminBulkAction({ action: "delete" as never })).rejects.toThrow();
    const res = await ownerCaller.lamma.admin.adminBulkAction({ action: "ban" });
    expect(res.success).toBe(true);
    await ownerCaller.lamma.admin.adminBulkAction({ action: "unban" }).catch(() => {});
  });

  it("bulk ban protects the official gold accounts, and writes a permanent audit record (shared DB)", async () => {
    // Ensure official gold accounts exist.
    const goldUsers = await ownerCaller.lamma.admin.adminListOfficials();
    for (const official of goldUsers.officials) {
      if (official.isBanned) await ownerCaller.lamma.admin.unbanUser({ userId: official.id }).catch(() => {});
    }
    const u1 = randomName("lm_bd1");
    const u2 = randomName("lm_bd2");
    await alice.caller.lamma.auth.register({ username: u1, password: "secret123", displayName: "EE", email: `${u1}@t.com` });
    await alice.caller.lamma.auth.register({ username: u2, password: "secret123", displayName: "EE", email: `${u2}@t.com` });

    const res = await ownerCaller.lamma.admin.adminBulkAction({ action: "ban" });
    expect(res.success).toBe(true);
    // Official gold accounts survive the bulk ban.
    const goldAfter = await ownerCaller.lamma.admin.adminListOfficials();
    for (const official of goldAfter.officials) {
      const row = (await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: official.username })).users.find(u => u.username === official.username);
      expect(row?.isBanned).toBe(false);
    }
    // Test users got banned but still exist.
    const afterBan = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: u1 });
    expect(afterBan.users.find(u => u.username === u1)?.isBanned).toBe(true);
    // Permanent audit record exists for the bulk ban.
    const log = await ownerCaller.lamma.admin.adminAuditLog({ page: 1 });
    expect(log.entries.some(e => e.action === "bulk-ban")).toBe(true);
    // Cleanup.
    await ownerCaller.lamma.admin.adminBulkAction({ action: "unban" }).catch(() => {});
  });

  it("adminBulkAction bans/unbans users, protects the official gold account, and writes a permanent audit record", async () => {
    // Official gold account may be absent in shared/CI DBs — create it fresh if missing so the protection test is meaningful.
    const official = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: "cplus_tv" });
    let officialId: number | undefined = official.users.find(u => u.username === "cplus_tv" && u.verified === "gold")?.id;
    if (!officialId) {
      const usernameTaken = official.users.find(u => u.username === "cplus_tv");
      if (usernameTaken) {
        // Username collision from a previous run: promote the existing one to gold.
        await ownerCaller.lamma.admin.adminManageUser({ userId: usernameTaken.id, verified: "gold" }).catch(() => {});
        officialId = usernameTaken.id;
      } else {
        const tmp = await alice.caller.lamma.auth.register({ username: "cplus_tv", password: "secret123", displayName: "CPlus TV", email: "cplus_tv@test.com" });
        await ownerCaller.lamma.admin.adminManageUser({ userId: tmp.user.id, verified: "gold" }).catch(() => {});
        officialId = tmp.user.id;
      }
    }
    const u1 = randomName("lm_b1");
    const u2 = randomName("lm_b2");
    await alice.caller.lamma.auth.register({ username: u1, password: "secret123", displayName: "EE", email: `${u1}@t.com` });
    await alice.caller.lamma.auth.register({ username: u2, password: "secret123", displayName: "EE", email: `${u2}@t.com` });
    const before = await ownerCaller.lamma.admin.adminListUsers({ page: 1 });
    expect(before.total).toBeGreaterThanOrEqual(2);

    const ban = await ownerCaller.lamma.admin.adminBulkAction({ action: "ban" });
    expect(ban.action).toBe("ban");
    // The official gold account (cplus_tv) is never banned by bulk actions — verify via targeted search (pagination may hide it in a large shared DB).
    const officialAfterBan = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: "cplus_tv", verified: "gold" });
    expect(officialAfterBan.users.length).toBe(1);
    expect(officialAfterBan.users[0].isBanned).toBe(false);
    // Test users got banned.
    const afterBan = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: u1 });
    expect(afterBan.users.find(u => u.username === u1)?.isBanned).toBe(true);

    const unban = await ownerCaller.lamma.admin.adminBulkAction({ action: "unban" });
    expect(unban.action).toBe("unban");
    const afterUnban = await ownerCaller.lamma.admin.adminListUsers({ page: 1 });
    expect(afterUnban.users.filter(u => u.isBanned).length).toBe(0);

    // A permanent audit record must exist for the bulk ban action.
    const audit = await ownerCaller.lamma.admin.adminAuditLog({ page: 1 });
    expect(audit.entries.some(e => e.action === "bulk-ban" && e.actorName === "owner")).toBe(true);
  }, 30_000);

  it("deleteUser bans a user (never deletes) and writes a permanent audit record", async () => {
    const u = randomName("lm_del2");
    const reg = await alice.caller.lamma.auth.register({ username: u, password: "secret123", displayName: "DD", email: `${u}@t.com` });
    const post = await alice.caller.lamma.posts.create({ text: "to-be-kept" });
    await ownerCaller.lamma.admin.deleteUser({ userId: reg.user.id });
    // Account preserved, banned instead of deleted.
    const list = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: u });
    expect(list.users.length).toBe(1);
    expect(list.users[0].isBanned).toBe(true);
    // Data preserved: post still exists in the database (hidden from feeds while banned).
    const posts = await ownerCaller.lamma.admin.adminListPosts({ page: 1, userId: reg.user.id });
    expect(posts.posts.some(p => p.post.id === post.postId)).toBe(true);
    // Permanent audit record with actor and details.
    const audit = await ownerCaller.lamma.admin.adminAuditLog({ page: 1 });
    expect(audit.entries.some(e => e.action === "ban-user")).toBe(true);
    // Cleanup: unban.
    await ownerCaller.lamma.admin.adminBulkAction({ action: "unban" }).catch(() => {});
  });

  it("adminRevealOwnerLogin shows login data, updates the password, and writes a permanent audit record", async () => {
    // Ensure the gold official account exists first.
    const official = await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: "cplus_tv" });
    let officialUser = official.users.find(u => u.username === "cplus_tv" && u.verified === "gold");
    if (!officialUser) {
      const existing = official.users.find(u => u.username === "cplus_tv");
      if (existing) {
        await ownerCaller.lamma.admin.adminManageUser({ userId: existing.id, verified: "gold" }).catch(() => {});
        officialUser = (await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: "cplus_tv" })).users.find(u => u.username === "cplus_tv");
      } else {
        const tmp = await alice.caller.lamma.auth.register({ username: "cplus_tv", password: "secret123", displayName: "CPlus TV", email: "cplus_tv@test.com" });
        await ownerCaller.lamma.admin.adminManageUser({ userId: tmp.user.id, verified: "gold" }).catch(() => {});
        officialUser = (await ownerCaller.lamma.admin.adminListUsers({ page: 1, search: "cplus_tv" })).users.find(u => u.username === "cplus_tv");
      }
    }
    expect(officialUser, "official gold account must exist").toBeTruthy();

    // Multiple official gold accounts are supported (e.g. cplus_tv and hassan_clos)
    const goldUsers = await ownerCaller.lamma.admin.adminListOfficials();
    expect(goldUsers.officials.length).toBeGreaterThanOrEqual(1);

    const data = await ownerCaller.lamma.admin.adminRevealOwnerLogin({});
    expect(data.username.length).toBeGreaterThan(0);
    expect(data.newPassword.length).toBeGreaterThanOrEqual(14);
    expect(goldUsers.officials.map(o => o.id)).toContainEqual(data.targetId);

    // The generated password must actually log the official account in.
    // Ensure the account is not banned from previous bulk tests.
    await ownerCaller.lamma.admin.unbanUser({ userId: data.targetId }).catch(() => {});
    const anon = makeCtx();
    const login = await anon.caller.lamma.auth.login({ username: "cplus_tv", password: data.newPassword });
    expect(login.user.username).toBe("cplus_tv");

    // A permanent audit record must exist for the reveal.
    const audit = await ownerCaller.lamma.admin.adminAuditLog({ page: 1 });
    expect(audit.entries.some(e => e.action === "reveal-owner-login")).toBe(true);
  }, 30_000);

  it("maintenance status and toggle for lamma section", async () => {
    // Reset any prior maintenance state.
    await ownerCaller.lamma.settings.setMaintenance({ isActive: false, clearImage: true }).catch(() => {});
    const initial = await alice.caller.lamma.settings.maintenanceStatus();
    expect(initial.isActive).toBe(false);

    // Non-admin cannot toggle maintenance.
    await expect(
      alice.caller.lamma.settings.setMaintenance({ isActive: true, title: "تحديث" }),
    ).rejects.toThrow();

    // Admin activates maintenance with title.
    const activated = await ownerCaller.lamma.settings.setMaintenance({ isActive: true, title: "لمة تحت التطوير" });
    expect(activated.success).toBe(true);
    const active = await alice.caller.lamma.settings.maintenanceStatus();
    expect(active.isActive).toBe(true);
    expect(active.title).toBe("لمة تحت التطوير");

    // Admin deactivates maintenance.
    const deactivated = await ownerCaller.lamma.settings.setMaintenance({ isActive: false });
    expect(deactivated.success).toBe(true);
    const closed = await alice.caller.lamma.settings.maintenanceStatus();
    expect(closed.isActive).toBe(false);
  }, 30_000);

  it("setMaintenance uploads an image when activating", async () => {
    await ownerCaller.lamma.settings.setMaintenance({ isActive: false, clearImage: true }).catch(() => {});
    // Small valid PNG base64 (1x1 white pixel).
    const pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    await ownerCaller.lamma.settings.setMaintenance({ isActive: true, title: "صيانة مع صورة", imageBase64: pngBase64 });
    const status = await alice.caller.lamma.settings.maintenanceStatus();
    expect(status.isActive).toBe(true);
    expect(status.imageUrl).toContain("/media/");
    // Cleanup.
    await ownerCaller.lamma.settings.setMaintenance({ isActive: false });
  }, 30_000);
});


describe("lamma profile enhancement suite", () => {
  it("persists extended metadata, social links, privacy, and a non-destructive activity record", async () => {
    const ctx = makeCtx();
    const username = randomName("lm_prof");
    const registered = await ctx.caller.lamma.auth.register({ username, password: "secret123", displayName: "Profile Suite" });
    const userId = registered.user.id;
    await ctx.caller.lamma.users.updateProfile({
      profession: "مصمم",
      city: "بغداد",
      interests: "تقنية, إعلام",
      socialLinks: { youtube: "https://youtube.com/@profile" },
      profilePrivacy: { city: "followers", interests: "public" },
      coverMotionEnabled: false,
      followNotifyDefault: true,
      lastSeenPrivacy: "followers",
      mentionPrivacy: "followers",
    });
    const profile = await ctx.caller.lamma.users.profile({ userId });
    expect(profile.user.profession).toBe("مصمم");
    expect(profile.user.city).toBe("بغداد");
    expect(profile.user.coverMotionEnabled).toBe(false);
    expect(profile.user.socialLinks).toContain("youtube");
    const activity = await ctx.caller.lamma.users.activityLog({ userId, limit: 20 });
    expect(activity.items.some(item => item.action === "profile-update")).toBe(true);
  });

  it("creates temporary stories and soft-archives/restores profile projects", async () => {
    const ctx = makeCtx();
    const username = randomName("lm_story");
    const registered = await ctx.caller.lamma.auth.register({ username, password: "secret123", displayName: "Story Project" });
    const userId = registered.user.id;
    const story = await ctx.caller.lamma.stories.create({ mediaUrl: "/media/lamma/story-test.png", mediaType: "image", caption: "اختبار" });
    expect(story.success).toBe(true);
    const stories = await ctx.caller.lamma.stories.list({ userId, includeExpired: true });
    expect(stories.items.some(item => item.id === story.id)).toBe(true);
    const project = await ctx.caller.lamma.projects.add({ title: "مشروع اختبار", description: "وصف", url: "https://example.com", imageUrl: null });
    expect(project.success).toBe(true);
    await ctx.caller.lamma.projects.update({ id: project.id, isArchived: true });
    const archived = await ctx.caller.lamma.projects.list({ userId, includeArchived: true });
    expect(archived.items.find(item => item.id === project.id)?.isArchived).toBe(true);
    await ctx.caller.lamma.projects.update({ id: project.id, isArchived: false });
    const restored = await ctx.caller.lamma.projects.list({ userId });
    expect(restored.items.some(item => item.id === project.id)).toBe(true);
  });

  it("returns privacy-aware profile statistics and liked/media-compatible data", async () => {
    const ctx = makeCtx();
    const username = randomName("lm_stat");
    const registered = await ctx.caller.lamma.auth.register({ username, password: "secret123", displayName: "Stats User" });
    const stats = await ctx.caller.lamma.users.stats({ userId: registered.user.id });
    expect(stats).toEqual(expect.objectContaining({ views: expect.any(Number), posts: expect.any(Number), followers: expect.any(Number) }));
    const liked = await ctx.caller.lamma.users.likedPosts({ userId: registered.user.id, limit: 10 });
    expect(Array.isArray(liked.items)).toBe(true);
  });
});


describe("lamma profile analytics and moderation safeguards", () => {
  it("blocks story-view recording when the owner makes stories private", async () => {
    const owner = makeCtx();
    const viewer = makeCtx();
    const ownerName = randomName("lm_priv");
    const viewerName = randomName("lm_view");
    const registeredOwner = await owner.caller.lamma.auth.register({ username: ownerName, password: "secret123", displayName: "Private Owner" });
    await viewer.caller.lamma.auth.register({ username: viewerName, password: "secret123", displayName: "Viewer" });
    const story = await owner.caller.lamma.stories.create({ mediaUrl: "/media/lamma/private-story.png", mediaType: "image", caption: "خاص" });
    await owner.caller.lamma.users.updateProfile({ profilePrivacy: { stories: "private" } });
    const result = await viewer.caller.lamma.stories.recordView({ storyId: story.id });
    expect(result).toEqual({ recorded: false, reason: "private" });
    const analytics = await owner.caller.lamma.stories.analytics({ userId: registeredOwner.user.id });
    expect(analytics.totalViews).toBe(0);
  });

  it("protects the advertising review queue from non-admin users", async () => {
    const ctx = makeCtx();
    const username = randomName("lm_ad").slice(0, 30);
    await ctx.caller.lamma.auth.register({ username, password: "secret123", displayName: "Ad Guard" });
    await expect(ctx.caller.lamma.admin.adModeration.list({ status: "all" })).rejects.toThrow();
  });
});


describe("lamma story interaction safeguards", () => {
  it("retains reactions and keeps reply text private from other viewers", async () => {
    const owner = makeCtx();
    const viewer = makeCtx();
    const ownerName = randomName("lm_react_o").slice(0, 30);
    const viewerName = randomName("lm_react_v").slice(0, 30);
    const registeredOwner = await owner.caller.lamma.auth.register({ username: ownerName, password: "secret123", displayName: "Story Owner" });
    await viewer.caller.lamma.auth.register({ username: viewerName, password: "secret123", displayName: "Story Viewer" });
    const story = await owner.caller.lamma.stories.create({ mediaUrl: "/media/lamma/interactive-story.png", mediaType: "image", caption: "تفاعل" });

    await viewer.caller.lamma.stories.recordView({ storyId: story.id });
    await viewer.caller.lamma.stories.react({ storyId: story.id, reaction: "🔥" });
    await viewer.caller.lamma.stories.reply({ storyId: story.id, text: "رد خاص" });

    const ownerInteractions = await owner.caller.lamma.stories.interactions({ storyId: story.id });
    expect(ownerInteractions.reactions).toEqual(expect.arrayContaining([expect.objectContaining({ reaction: "🔥", count: 1 })]));
    expect(ownerInteractions.replies.some(reply => reply.text === "رد خاص")).toBe(true);

    const viewerInteractions = await viewer.caller.lamma.stories.interactions({ storyId: story.id });
    expect(viewerInteractions.replyCount).toBeGreaterThanOrEqual(1);
    expect(viewerInteractions.replies).toEqual([]);

    const analytics = await owner.caller.lamma.stories.analytics({ userId: registeredOwner.user.id });
    expect(analytics.totalViews).toBeGreaterThanOrEqual(1);
  });

  it("does not allow interaction with a private story", async () => {
    const owner = makeCtx();
    const viewer = makeCtx();
    const ownerName = randomName("lm_priv_o").slice(0, 30);
    const viewerName = randomName("lm_priv_v").slice(0, 30);
    await owner.caller.lamma.auth.register({ username: ownerName, password: "secret123", displayName: "Private Story Owner" });
    await viewer.caller.lamma.auth.register({ username: viewerName, password: "secret123", displayName: "Private Story Viewer" });
    const story = await owner.caller.lamma.stories.create({ mediaUrl: "/media/lamma/private-interaction.png", mediaType: "image", caption: "خاص" });
    await owner.caller.lamma.users.updateProfile({ profilePrivacy: { stories: "private" } });

    await expect(viewer.caller.lamma.stories.react({ storyId: story.id, reaction: "❤️" })).rejects.toThrow();
    await expect(viewer.caller.lamma.stories.reply({ storyId: story.id, text: "يجب أن يُحجب" })).rejects.toThrow();
  });
});


describe("lamma stories lifecycle and interactions", () => {
  it("keeps drafts private to their owner and publishes interactive stories", async () => {
    const owner = makeCtx();
    const viewer = makeCtx();
    const ownerName = randomName("st_owner");
    const viewerName = randomName("st_viewer");
    await owner.caller.lamma.auth.register({ username: ownerName, password: "secret123", displayName: "Story Owner" });
    const ownerId = (await owner.caller.lamma.auth.me()).user!.id;
    await viewer.caller.lamma.auth.register({ username: viewerName, password: "secret123", displayName: "Story Viewer" });

    const draft = await owner.caller.lamma.stories.create({
      mediaUrl: "https://example.com/draft.jpg",
      mediaType: "image",
      status: "draft",
      caption: "مسودة محفوظة",
      interactive: { type: "none" },
    });
    const ownerStories = await owner.caller.lamma.stories.list({ userId: ownerId, includeExpired: true });
    expect(ownerStories.items.some(story => story.id === draft.id && story.status === "draft")).toBe(true);
    const viewerStories = await viewer.caller.lamma.stories.list({ userId: ownerId, includeExpired: false });
    expect(viewerStories.items.some(story => story.id === draft.id)).toBe(false);

    const published = await owner.caller.lamma.stories.create({
      mediaUrl: "https://example.com/poll.jpg",
      mediaType: "image",
      status: "published",
      caption: "استطلاع القصة",
      interactive: { type: "poll", question: "هل أعجبك؟", options: ["نعم", "ليس بعد"] },
    });
    const visible = await viewer.caller.lamma.stories.list({ userId: ownerId, includeExpired: false });
    expect(visible.items.some(story => story.id === published.id && story.interactiveType === "poll")).toBe(true);

    await viewer.caller.lamma.stories.react({ storyId: published.id, reaction: "🔥" });
    await viewer.caller.lamma.stories.respond({ storyId: published.id, value: "نعم" });
    const interactions = await owner.caller.lamma.stories.interactions({ storyId: published.id });
    expect(interactions.reactions).toEqual(expect.arrayContaining([{ reaction: "🔥", count: 1 }]));
    expect(interactions.responses.some(response => response.kind === "vote" && response.value === "نعم")).toBe(true);

    const filtered = await owner.caller.lamma.stories.ownerInteractions({ userId: ownerId, storyId: published.id, kind: "all", from: new Date(Date.now() - 60_000), to: new Date(Date.now() + 60_000) });
    expect(filtered.some(item => item.kind === "reaction" && item.reaction === "🔥")).toBe(true);
    expect(filtered.some(item => item.kind === "vote" && item.value === "نعم")).toBe(true);
    const future = await owner.caller.lamma.stories.ownerInteractions({ userId: ownerId, storyId: published.id, kind: "all", from: new Date(Date.now() + 86_400_000) });
    expect(future).toHaveLength(0);
  });

  it("rejects invalid poll choices and keeps story records instead of deleting them", async () => {
    const owner = makeCtx();
    const viewer = makeCtx();
    const ownerName = randomName("stg_o");
    const viewerName = randomName("stg_v");
    await owner.caller.lamma.auth.register({ username: ownerName, password: "secret123", displayName: "Guard Owner" });
    const ownerId = (await owner.caller.lamma.auth.me()).user!.id;
    await viewer.caller.lamma.auth.register({ username: viewerName, password: "secret123", displayName: "Guard Viewer" });
    const story = await owner.caller.lamma.stories.create({
      mediaUrl: "https://example.com/guard-poll.jpg",
      mediaType: "image",
      status: "published",
      interactive: { type: "poll", question: "اختيار", options: ["أ", "ب"] },
    });
    await expect(viewer.caller.lamma.stories.respond({ storyId: story.id, value: "ج" })).rejects.toThrow();
    const ownerStories = await owner.caller.lamma.stories.list({ userId: ownerId, includeExpired: true });
    expect(ownerStories.items.some(item => item.id === story.id)).toBe(true);
  });
});


describe("lamma story preview and push delivery safeguards", () => {
  it("keeps push preference opt-in and scoped to the current user", async () => {
    const first = makeCtx();
    const second = makeCtx();
    await first.caller.lamma.auth.register({ username: randomName("pv_push_a"), password: "secret123", displayName: "Push A" });
    await second.caller.lamma.auth.register({ username: randomName("pv_push_b"), password: "secret123", displayName: "Push B" });

    expect((await first.caller.lamma.stories.pushPreferences.get()).enabled).toBe(false);
    await first.caller.lamma.stories.pushPreferences.set({ enabled: true });
    expect((await first.caller.lamma.stories.pushPreferences.get()).enabled).toBe(true);
    expect((await second.caller.lamma.stories.pushPreferences.get()).enabled).toBe(false);
  });

  it("returns only the current user's delivery records", async () => {
    const ctx = makeCtx();
    await ctx.caller.lamma.auth.register({ username: randomName("pv_log"), password: "secret123", displayName: "Delivery Log" });
    const records = await ctx.caller.lamma.stories.deliveryLog.list({ limit: 20 });
    expect(Array.isArray(records)).toBe(true);
    for (const record of records) {
      expect(record).not.toHaveProperty("endpoint");
      expect(record).not.toHaveProperty("p256dh");
      expect(record).not.toHaveProperty("auth");
    }
  });
});

describe("lamma preview draft persistence", () => {
  it("persists the complete preview payload as an owner-only draft", async () => {
    const owner = makeCtx();
    const viewer = makeCtx();
    const ownerName = randomName("pvdo");
    const viewerName = randomName("pvdv");
    await owner.caller.lamma.auth.register({ username: ownerName, password: "secret123", displayName: "Preview Owner" });
    const ownerId = (await owner.caller.lamma.auth.me()).user!.id;
    await viewer.caller.lamma.auth.register({ username: viewerName, password: "secret123", displayName: "Preview Viewer" });
    const created = await owner.caller.lamma.stories.create({
      mediaUrl: "https://example.com/preview-draft.jpg",
      mediaType: "image",
      caption: "معاينة محفوظة",
      status: "draft",
      interactive: { type: "poll", question: "هل نطلقها؟", options: ["نعم", "لاحقًا"] },
    });
    const ownerStories = await owner.caller.lamma.stories.list({ userId: ownerId, includeExpired: true });
    const draft = ownerStories.items.find(item => item.id === created.id);
    expect(draft).toEqual(expect.objectContaining({ id: created.id, status: "draft", mediaUrl: "https://example.com/preview-draft.jpg", caption: "معاينة محفوظة", interactiveType: "poll" }));
    expect(JSON.parse(draft!.interactiveData!)).toEqual({ type: "poll", question: "هل نطلقها؟", options: ["نعم", "لاحقًا"] });
    const viewerStories = await viewer.caller.lamma.stories.list({ userId: ownerId, includeExpired: true });
    expect(viewerStories.items.some(item => item.id === created.id)).toBe(false);
  });
});

describe("lamma homepage story feed", () => {
  it("returns published stories and excludes drafts from the public feed", async () => {
    const owner = makeCtx();
    const ownerName = randomName("home_feed");
    await owner.caller.lamma.auth.register({ username: ownerName, password: "secret123", displayName: "Homepage Stories" });
    const published = await owner.caller.lamma.stories.create({ mediaUrl: "https://example.com/home-story.jpg", mediaType: "image", caption: "قصة الصفحة الرئيسية", status: "published" });
    const draft = await owner.caller.lamma.stories.create({ mediaUrl: "https://example.com/home-draft.jpg", mediaType: "image", caption: "مسودة مخفية", status: "draft" });
    const feed = await makeCtx().caller.lamma.stories.feed({ limit: 30 });
    expect(feed.items.some(item => item.story.id === published.id)).toBe(true);
    expect(feed.items.some(item => item.story.id === draft.id)).toBe(false);
    expect(feed.items.find(item => item.story.id === published.id)?.user.username).toBe(ownerName);
  });
});


describe("lamma story quick reply preferences", () => {
  it("stores quick replies per owner, normalizes them, and keeps them isolated", async () => {
    const first = makeCtx();
    const second = makeCtx();
    await first.caller.lamma.auth.register({ username: randomName("qra"), password: "secret123", displayName: "Quick Reply A" });
    await second.caller.lamma.auth.register({ username: randomName("qrb"), password: "secret123", displayName: "Quick Reply B" });

    const saved = await first.caller.lamma.stories.quickReplies.set({
      replies: ["  شكرًا لك  ", "رد مخصص", "رد مخصص", "ثالث", "رابع", "خامس", "سادس", "سابع"],
    });
    expect(saved.replies).toEqual(["شكرًا لك", "رد مخصص", "ثالث", "رابع", "خامس", "سادس", "سابع"]);
    await expect(first.caller.lamma.stories.quickReplies.get()).resolves.toEqual({ replies: saved.replies });
    await expect(second.caller.lamma.stories.quickReplies.get()).resolves.toEqual({ replies: [] });
  });
});
