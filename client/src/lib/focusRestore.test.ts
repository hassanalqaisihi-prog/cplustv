import { describe, expect, it, vi } from "vitest";
import { restorePrimaryFocus } from "./focusRestore";

function target(tabIndex: string | null = null) {
  let currentTabIndex = tabIndex;
  return {
    focus: vi.fn(),
    getAttribute: vi.fn(() => currentTabIndex),
    setAttribute: vi.fn((_name: string, value: string) => { currentTabIndex = value; }),
  };
}

describe("restorePrimaryFocus", () => {
  it("prioritises the named primary-content anchor", () => {
    const namedMain = target();
    const pageMain = target();
    const body = target();

    expect(restorePrimaryFocus({ getElementById: vi.fn(() => namedMain), querySelector: vi.fn(() => pageMain), body })).toBe("main-content");
    expect(namedMain.setAttribute).toHaveBeenCalledWith("tabindex", "-1");
    expect(namedMain.focus).toHaveBeenCalledOnce();
    expect(pageMain.focus).not.toHaveBeenCalled();
  });

  it("falls back to the page main landmark when the home anchor is absent", () => {
    const pageMain = target("-1");
    const body = target();

    expect(restorePrimaryFocus({ getElementById: vi.fn(() => null), querySelector: vi.fn(() => pageMain), body })).toBe("main");
    expect(pageMain.setAttribute).not.toHaveBeenCalled();
    expect(pageMain.focus).toHaveBeenCalledOnce();
  });

  it("uses the document body only when no main landmark is available", () => {
    const body = target();

    expect(restorePrimaryFocus({ getElementById: vi.fn(() => null), querySelector: vi.fn(() => null), body })).toBe("body");
    expect(body.focus).toHaveBeenCalledOnce();
  });
});
