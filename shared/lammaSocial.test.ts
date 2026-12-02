import { describe, expect, it } from "vitest";
import {
  computeAchievements,
  computeLevel,
  computeTrendingTags,
  extractHashtags,
  feedReason,
  normalizeHashtag,
  parseInterests,
  scoreFeedPost,
  slugifyCommunity,
  textMatchesInterests,
  type FeedSignals,
} from "./lammaSocial";

const NOW = new Date("2026-01-10T12:00:00Z").getTime();
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000);
const base: FeedSignals = {
  likesCount: 0,
  commentsCount: 0,
  repostsCount: 0,
  createdAt: hoursAgo(1),
  authorFollowed: false,
  inJoinedCommunity: false,
  matchesInterest: false,
};

describe("hashtags", () => {
  it("extracts unique Arabic and Latin hashtags and normalizes them", () => {
    expect(extractHashtags("أهلاً #بغداد و #Baghdad ثم #بغداد مرة أخرى #بـغـداد")).toEqual(["بغداد", "baghdad"]);
  });
  it("ignores too-short tags and empty text", () => {
    expect(extractHashtags("#a نص")).toEqual([]);
    expect(extractHashtags(null)).toEqual([]);
  });
  it("normalizes leading hashes and tatweel", () => {
    expect(normalizeHashtag("##تـقـنـيـة")).toBe("تقنية");
  });
  it("ranks trending tags by post count then engagement", () => {
    const tags = computeTrendingTags([
      { text: "#رياضة اليوم", likesCount: 1, commentsCount: 0 },
      { text: "#رياضة و #تقنية", likesCount: 0, commentsCount: 0 },
      { text: "#تقنية #تقنية", likesCount: 10, commentsCount: 5 },
      { text: "بلا وسوم", likesCount: 99, commentsCount: 99 },
    ]);
    expect(tags.map(t => t.tag)).toEqual(["تقنية", "رياضة"]);
    expect(tags[0]).toEqual({ tag: "تقنية", posts: 2, engagement: 20 });
  });
});

describe("feed ranking", () => {
  it("prefers engaged posts over quiet ones of the same age", () => {
    expect(scoreFeedPost({ ...base, likesCount: 20 }, NOW)).toBeGreaterThan(scoreFeedPost(base, NOW));
  });
  it("decays with age so a fresh post beats an equally engaged old one", () => {
    const fresh = scoreFeedPost({ ...base, likesCount: 5 }, NOW);
    const old = scoreFeedPost({ ...base, likesCount: 5, createdAt: hoursAgo(72) }, NOW);
    expect(fresh).toBeGreaterThan(old);
  });
  it("boosts followed authors, joined communities and interests", () => {
    const plain = scoreFeedPost(base, NOW);
    expect(scoreFeedPost({ ...base, authorFollowed: true }, NOW)).toBeGreaterThan(plain);
    expect(scoreFeedPost({ ...base, inJoinedCommunity: true }, NOW)).toBeGreaterThan(plain);
    expect(scoreFeedPost({ ...base, matchesInterest: true }, NOW)).toBeGreaterThan(plain);
  });
  it("never returns a negative or NaN score, even for future timestamps", () => {
    const score = scoreFeedPost({ ...base, createdAt: new Date(NOW + 3_600_000) }, NOW);
    expect(Number.isFinite(score)).toBe(true);
    expect(score).toBeGreaterThan(0);
  });
  it("explains the reason with a stable priority", () => {
    expect(feedReason({ ...base, authorFollowed: true, inJoinedCommunity: true })).toBe("following");
    expect(feedReason({ ...base, inJoinedCommunity: true, matchesInterest: true })).toBe("community");
    expect(feedReason({ ...base, matchesInterest: true })).toBe("interest");
    expect(feedReason({ ...base, likesCount: 5 })).toBe("trending");
    expect(feedReason(base)).toBe("recent");
  });
});

describe("interests", () => {
  it("parses free text with Arabic and Latin separators", () => {
    expect(parseInterests("تصوير، تقنية, Design\nرياضة")).toEqual(["تصوير", "تقنية", "design", "رياضة"]);
  });
  it("parses a JSON array and drops non-strings", () => {
    expect(parseInterests('["تصوير", 5, "ألعاب"]')).toEqual(["تصوير", "ألعاب"]);
  });
  it("returns nothing for empty input", () => {
    expect(parseInterests(null)).toEqual([]);
    expect(parseInterests("")).toEqual([]);
  });
  it("matches interests inside post text", () => {
    expect(textMatchesInterests("جلسة تصوير في شارع المتنبي", ["تصوير"])).toBe(true);
    expect(textMatchesInterests("مباراة اليوم", ["تصوير"])).toBe(false);
    expect(textMatchesInterests(null, ["تصوير"])).toBe(false);
  });
});

describe("communities", () => {
  it("builds a safe latin slug", () => {
    expect(slugifyCommunity("  Baghdad Photographers!! ")).toBe("baghdad-photographers");
  });
  it("returns an empty slug for Arabic-only names so the server generates one", () => {
    expect(slugifyCommunity("مصورو بغداد")).toBe("");
  });
});

describe("achievements and levels", () => {
  const empty = {
    posts: 0,
    likesReceived: 0,
    commentsReceived: 0,
    followers: 0,
    repostsReceived: 0,
    communitiesJoined: 0,
    communitiesOwned: 0,
    accountAgeDays: 0,
  };
  it("locks everything for a brand-new account", () => {
    const achievements = computeAchievements(empty);
    expect(achievements.every(a => !a.unlocked && a.current === 0)).toBe(true);
    expect(computeLevel(achievements)).toMatchObject({ level: 1, points: 0, floor: 0, next: 50 });
  });
  it("unlocks by real thresholds and caps progress at the target", () => {
    const achievements = computeAchievements({ ...empty, posts: 30, followers: 10 });
    const byId = Object.fromEntries(achievements.map(a => [a.id, a]));
    expect(byId["first-post"].unlocked).toBe(true);
    expect(byId["writer"]).toMatchObject({ unlocked: true, current: 25, target: 25 });
    expect(byId["storyteller"]).toMatchObject({ unlocked: false, current: 30, target: 100 });
    expect(byId["circle"].unlocked).toBe(true);
    // 10 + 50 + 30 = 90 نقطة => المستوى الثاني
    expect(computeLevel(achievements)).toMatchObject({ level: 2, points: 90, floor: 50, next: 150 });
  });
  it("reaches the top level with no next threshold", () => {
    const achievements = computeAchievements({
      posts: 1000,
      likesReceived: 1000,
      commentsReceived: 1000,
      followers: 1000,
      repostsReceived: 1000,
      communitiesJoined: 10,
      communitiesOwned: 2,
      accountAgeDays: 999,
    });
    const level = computeLevel(achievements);
    expect(level.level).toBe(5);
    expect(level.next).toBeNull();
  });
});
