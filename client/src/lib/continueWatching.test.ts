import { describe, expect, it } from "vitest";
import { mergeContinueWatching, type ContinueWatchingEntry } from "./continueWatching";

const entry = (programId: number, episodeId: string, updatedAt: number): ContinueWatchingEntry => ({
  programId,
  episodeId,
  updatedAt,
  programTitle: `برنامج ${programId}`,
  episodeTitle: `حلقة ${episodeId}`,
});

describe("mergeContinueWatching", () => {
  it("يضع آخر حلقة شاهدها المستخدم في البداية ويزيل التكرار", () => {
    const result = mergeContinueWatching([entry(1, "10", 20), entry(1, "11", 10)], entry(1, "10", 30));
    expect(result.map(item => item.episodeId)).toEqual(["10", "11"]);
    expect(result[0]?.updatedAt).toBe(30);
  });

  it("يحتفظ بقائمة صغيرة مرتبة بأحدث عمليات المشاهدة", () => {
    const existing = Array.from({ length: 12 }, (_, index) => entry(index + 1, String(index), index));
    const result = mergeContinueWatching(existing, entry(20, "20", 50));
    expect(result).toHaveLength(12);
    expect(result[0]?.programId).toBe(20);
  });
});
