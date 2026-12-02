import { describe, expect, it } from "vitest";
import { formatProgramCountdown, getNextScheduledProgram } from "./programSchedule";

describe("getNextScheduledProgram", () => {
  it("returns the closest valid scheduled programme in the current week", () => {
    const now = new Date(2026, 7, 19, 12, 30); // الأربعاء
    const result = getNextScheduledProgram([
      { id: "1", programTitle: "مساء CPlus", broadcastDay: "الخميس", broadcastTime: "10:00" },
      { id: "2", programTitle: "نشرة الظهيرة", broadcastDay: "الأربعاء", broadcastTime: "13:00" },
    ], now);

    expect(result?.program.programTitle).toBe("نشرة الظهيرة");
    expect(result?.minutesUntil).toBe(30);
  });

  it("moves a passed programme to the next week and skips incomplete schedules", () => {
    const now = new Date(2026, 7, 19, 12, 30); // الأربعاء
    const result = getNextScheduledProgram([
      { id: "1", programTitle: "برنامج أمس", broadcastDay: "الأربعاء", broadcastTime: "11:00" },
      { id: "2", programTitle: "غير مكتمل", broadcastDay: "الخميس" },
    ], now);

    expect(result?.minutesUntil).toBe(6 * 24 * 60 + 22 * 60 + 30);
    expect(formatProgramCountdown(90)).toBe("خلال 1 ساعة و30 دقيقة");
  });
});


describe("same-day schedule helpers", () => {
  it("maps Arabic weekdays and validates broadcast times", async () => {
    const { getDayIndex, minutesFromTime } = await import("./programSchedule");
    expect(getDayIndex("الاثنين")).toBe(1);
    expect(getDayIndex(" الجمعة ")).toBe(5);
    expect(minutesFromTime("09:30")).toBe(570);
    expect(minutesFromTime("24:00")).toBeNull();
    expect(minutesFromTime("09:75")).toBeNull();
  });

  it("finds the current and next entry without inventing a slot", async () => {
    const { getCurrentScheduleIndex, getNextSameDayScheduleIndex } = await import("./programSchedule");
    const entries = [{ broadcastTime: "08:00" }, { broadcastTime: "12:30" }, { broadcastTime: "19:00" }];
    expect(getCurrentScheduleIndex(entries, 750)).toBe(1);
    expect(getNextSameDayScheduleIndex(entries, 750)).toBe(2);
    expect(getCurrentScheduleIndex(entries, 420)).toBe(-1);
    expect(getNextSameDayScheduleIndex(entries, 1200)).toBe(-1);
  });

  it("formats the remaining time in Arabic", async () => {
    const { formatSameDayRemaining } = await import("./programSchedule");
    expect(formatSameDayRemaining(930, 900)).toBe("30 دقيقة");
    expect(formatSameDayRemaining(780, 600)).toBe("3 س 0 د");
    expect(formatSameDayRemaining(600, 630)).toBe("0 دقيقة");
  });
});
