import { describe, expect, it } from "vitest";
import { getMonthlyConversionRate } from "./monthlyAnalytics";

describe("getMonthlyConversionRate", () => {
  it("calculates a one-decimal conversion percentage", () => {
    expect(getMonthlyConversionRate(120, 17)).toBe(14.2);
  });

  it("returns zero when visits or conversions are unavailable", () => {
    expect(getMonthlyConversionRate(0, 9)).toBe(0);
    expect(getMonthlyConversionRate(75, 0)).toBe(0);
  });
});
