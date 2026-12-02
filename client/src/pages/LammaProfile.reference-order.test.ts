import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const profileSource = readFileSync(
  fileURLToPath(new URL("./LammaProfile.tsx", import.meta.url)),
  "utf8",
);

describe("LammaProfile story viewer initialization", () => {
  it("declares the active story id before deriving the active story", () => {
    const storyIdDeclaration = profileSource.indexOf(
      "const [activeStoryId, setActiveStoryId] = useState<number | null>(null);",
    );
    const activeStoryDerivation = profileSource.indexOf(
      "const activeStory = (storiesData?.items ?? []).find(story => story.id === activeStoryId) ?? null;",
    );

    expect(storyIdDeclaration).toBeGreaterThanOrEqual(0);
    expect(activeStoryDerivation).toBeGreaterThan(storyIdDeclaration);
  });
});
