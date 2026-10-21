import { describe, expect, it } from "vitest";
import { isCalendarDay, monthGrid, parseMonth, shiftMonth } from "@/features/calendar/calendar-day";

describe("calendar days (ADR 0043)", () => {
  it("accepts real dates only", () => {
    expect(isCalendarDay("2026-10-05")).toBe(true);
    expect(isCalendarDay("2026-02-30")).toBe(false);
    expect(isCalendarDay("2026-10-5")).toBe(false);
    expect(isCalendarDay(20261005)).toBe(false);
  });

  it("lays a month out in whole weeks starting on Monday", () => {
    // October 2026 starts on a Thursday and ends on a Saturday.
    const days = monthGrid("2026-10");
    expect(days[0]).toBe("2026-09-28");
    expect(days.at(-1)).toBe("2026-11-01");
    expect(days.length % 7).toBe(0);
  });

  it("reads and moves between months", () => {
    expect(parseMonth("2026-10")).toBe("2026-10");
    expect(parseMonth("2026-13")).toBeNull();
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});
