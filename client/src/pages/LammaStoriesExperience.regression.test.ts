import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const profileSource = readFileSync(
  fileURLToPath(new URL("./LammaProfile.tsx", import.meta.url)),
  "utf8",
);
const railSource = readFileSync(
  fileURLToPath(new URL("../components/lamma/StoryRail.tsx", import.meta.url)),
  "utf8",
);

describe("Lamma story experience safeguards", () => {
  it("keeps the viewer interaction paths and media feedback connected", () => {
    expect(profileSource).toContain("const handleStoryPointerDown =");
    expect(profileSource).toContain("const handleStoryPointerMove =");
    expect(profileSource).toContain("const handleStoryPointerUp =");
    expect(profileSource).toContain("storyHoldFeedback &&");
    expect(profileSource).toContain("storyMediaLoading &&");
    expect(profileSource).toContain("storyMediaError &&");
    expect(profileSource).toContain('aria-label="القصة السابقة"');
    expect(profileSource).toContain('aria-label="القصة التالية"');
  });

  it("keeps the composer preview local, interactive, and draft-aware", () => {
    expect(profileSource).toContain("const [storyPreviewUrl, setStoryPreviewUrl] = useState<string | null>(null);");
    expect(profileSource).toContain("URL.createObjectURL(storyFile)");
    expect(profileSource).toContain("URL.revokeObjectURL(objectUrl)");
    expect(profileSource).toContain("setStoryPreviewUrl(story.mediaUrl)");
    expect(profileSource).toContain("معاينة قبل النشر");
    expect(profileSource).toContain("storyInteractiveType === \"sticker\"");
    expect(profileSource).toContain("storyInteractiveType === \"poll\"");
    expect(profileSource).toContain("storyInteractiveType === \"question\"");
    expect(profileSource).toContain("storyPreviewFullscreen");
    expect(profileSource).toContain("ملء الشاشة");
    expect(profileSource).toContain("storyVisualStyle.scale");
    expect(profileSource).toContain("storyVisualStyle.offsetX");
    expect(profileSource).toContain("STORY_BACKGROUNDS");
    expect(profileSource).toContain("STORY_FILTERS");
    expect(profileSource).toContain("المعاينة الكاملة قبل النشر");
  });

  it("keeps the story rail accessible and recoverable", () => {
    expect(railSource).toContain('role="list"');
    expect(railSource).toContain('role="listitem"');
    expect(railSource).toContain('role="alert"');
    expect(railSource).toContain("إعادة المحاولة");
    expect(railSource).toContain("unseenCount");
  });
});
