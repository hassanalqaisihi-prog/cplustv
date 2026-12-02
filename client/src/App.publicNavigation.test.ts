import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Router } from "wouter";
import { PublicEscapeBar } from "./App";
import { PUBLIC_SUBPAGE_PATHS } from "./lib/publicNavigation";

function renderEscapeBar(path: string) {
  return renderToStaticMarkup(
    createElement(Router, { ssrPath: path }, createElement(PublicEscapeBar)),
  );
}

describe("PublicEscapeBar UI integration", () => {
  it("renders the actual shared navigation controls for every documented public sub-route", () => {
    for (const path of PUBLIC_SUBPAGE_PATHS) {
      const markup = renderEscapeBar(path);
      expect(markup, path).toContain('aria-label="التنقل في الصفحة الفرعية"');
      expect(markup, path).toContain("رجوع");
      expect(markup, path).toContain("الرئيسية");
      expect(markup, path).toContain('focus-visible:ring-2');
    }
  });

  it("does not render shared sub-page navigation on the homepage", () => {
    expect(renderEscapeBar("/")).toBe("");
  });
});
