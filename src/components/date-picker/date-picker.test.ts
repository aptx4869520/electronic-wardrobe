import { describe, expect, it } from "vitest";
import { formatDay, monthCells } from "@/components/date-picker/date-picker";

describe("monthCells", () => {
  it("starts on Monday, with blanks before the 1st", () => {
    // 1 Nov 2026 is a Sunday: six blanks, then the 1st.
    const cells = monthCells(2026, 10);
    expect(cells.slice(0, 7)).toEqual([null, null, null, null, null, null, "2026-11-01"]);
    expect(cells.at(-1)).toBe("2026-11-30");
  });

  it("knows a leap February", () => {
    expect(monthCells(2028, 1).at(-1)).toBe("2028-02-29");
  });
});

describe("formatDay", () => {
  it("writes the day out", () => {
    expect(formatDay("2026-11-22")).toBe("22 Nov 2026");
  });
});
