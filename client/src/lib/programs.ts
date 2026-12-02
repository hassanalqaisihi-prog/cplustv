export type ProgramEpisodeSummary = {
  id: number | string;
  createdAt: Date | string | number;
};

/** Returns the most recently published episode without mutating the source list. */
export function getLatestEpisode<T extends ProgramEpisodeSummary>(episodes: T[]): T | undefined {
  return episodes.reduce<T | undefined>((latest, episode) => {
    if (!latest) return episode;
    return new Date(episode.createdAt).getTime() > new Date(latest.createdAt).getTime() ? episode : latest;
  }, undefined);
}

export function getFeaturedEpisodeId(recommendedEpisodeId: number | null | undefined, episodes: ProgramEpisodeSummary[]): string | undefined {
  return recommendedEpisodeId != null ? String(recommendedEpisodeId) : episodes[0] ? String(episodes[0].id) : undefined;
}
