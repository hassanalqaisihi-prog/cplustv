import { describe, expect, it } from "vitest";
import { getNextCircularPlaylistIndex } from "./streamPlaylist";

describe("getNextCircularPlaylistIndex", () => {
  it("moves to the next item when more items remain", () => {
    expect(getNextCircularPlaylistIndex(1, 4)).toBe(2);
  });

  it("returns to the first item after the final item", () => {
    expect(getNextCircularPlaylistIndex(3, 4)).toBe(0);
  });

  it("starts from the first item when no item is selected", () => {
    expect(getNextCircularPlaylistIndex(-1, 3)).toBe(0);
  });

  it("has no next item for an empty list", () => {
    expect(getNextCircularPlaylistIndex(0, 0)).toBe(-1);
  });
});
