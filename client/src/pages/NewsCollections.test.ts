import { describe, expect, it } from "vitest";
import { collectionGridClass } from "./NewsCollections";

describe("collectionGridClass", () => {
  it("keeps one infographic card wide enough for desktop reading", () => {
    const classes = collectionGridClass("infographics", 1);

    expect(classes).toContain("w-full");
    expect(classes).toContain("max-w-2xl");
    expect(classes).not.toContain("max-w-md");
  });

  it("preserves the editorial three-column grid when multiple items exist", () => {
    expect(collectionGridClass("infographics", 2)).toBe("grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3");
    expect(collectionGridClass("gallery", 1)).toBe("grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3");
  });
});
