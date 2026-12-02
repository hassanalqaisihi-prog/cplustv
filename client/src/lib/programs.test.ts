import { describe, expect, it } from "vitest";
import { getFeaturedEpisodeId, getLatestEpisode } from "./programs";

describe("program episode helpers", () => {
  const episodes = [
    { id: 11, createdAt: new Date("2026-08-01T10:00:00.000Z") },
    { id: 12, createdAt: new Date("2026-08-18T10:00:00.000Z") },
    { id: 13, createdAt: new Date("2026-08-10T10:00:00.000Z") },
  ];

  it("selects the newest published episode without changing the input order", () => {
    expect(getLatestEpisode(episodes)?.id).toBe(12);
    expect(episodes.map((episode) => episode.id)).toEqual([11, 12, 13]);
  });

  it("keeps the explicitly recommended episode separate from the newest episode", () => {
    expect(getFeaturedEpisodeId(13, episodes)).toBe("13");
    expect(getFeaturedEpisodeId(null, episodes)).toBe("11");
  });
});
