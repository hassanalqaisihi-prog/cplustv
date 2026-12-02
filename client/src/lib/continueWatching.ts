export type ContinueWatchingEntry = {
  programId: number;
  programTitle: string;
  episodeId: string;
  episodeTitle: string;
  updatedAt: number;
};

const STORAGE_KEY = "cplus:continue-watching";
const MAX_ITEMS = 12;

export function mergeContinueWatching(entries: ContinueWatchingEntry[], entry: ContinueWatchingEntry): ContinueWatchingEntry[] {
  return [entry, ...entries.filter(item => !(item.programId === entry.programId && item.episodeId === entry.episodeId))]
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .slice(0, MAX_ITEMS);
}

export function readContinueWatching(): ContinueWatchingEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is ContinueWatchingEntry => Boolean(
      item && typeof item === "object" && typeof item.programId === "number" &&
      typeof item.programTitle === "string" && typeof item.episodeId === "string" &&
      typeof item.episodeTitle === "string" && typeof item.updatedAt === "number",
    ));
  } catch {
    return [];
  }
}

export function getContinueWatchingForProgram(programId: number): ContinueWatchingEntry | null {
  return readContinueWatching().find(entry => entry.programId === programId) ?? null;
}

export function saveContinueWatching(entry: ContinueWatchingEntry): ContinueWatchingEntry[] {
  const next = mergeContinueWatching(readContinueWatching(), entry);
  if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}
