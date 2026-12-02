import { describe, expect, it } from "vitest";
import { PUBLIC_SUBPAGE_PATHS, shouldShowPublicEscape } from "./publicNavigation";

describe("public return navigation policy", () => {
  it("shows the shared return bar on every documented public subpage", () => {
    for (const path of PUBLIC_SUBPAGE_PATHS) {
      expect(shouldShowPublicEscape(path)).toBe(true);
    }
    expect(shouldShowPublicEscape("/news/24")).toBe(true);
    expect(shouldShowPublicEscape("/programs/9")).toBe(true);
  });

  it("keeps the home, live, and admin routes out of the shared return bar", () => {
    for (const path of ["/", "/live", "/admin", "/admin/content", ]) {
      expect(shouldShowPublicEscape(path)).toBe(false);
    }
  });
});
