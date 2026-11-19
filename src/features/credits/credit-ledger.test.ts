import { describe, expect, it } from "vitest";
import { monthsLeft } from "@/features/credits/credit-ledger";

// A prepaid plan's months still to come (ADR 0084): one grant for each value it passes through.
describe("monthsLeft", () => {
  const end = new Date("2027-12-17T04:00:00Z");

  it("counts the month under way, so a month bought today is 1", () => {
    expect(monthsLeft(new Date("2026-11-17T04:00:00Z"), new Date("2026-12-17T04:00:00Z"))).toBe(1);
    expect(monthsLeft(new Date("2026-12-16T04:00:00Z"), new Date("2026-12-17T04:00:00Z"))).toBe(1);
  });

  it("passes through each month of a year once", () => {
    const seen = new Set<number>();
    for (let at = new Date("2026-12-17T04:00:00Z"); at < end; at = new Date(at.getTime() + 86_400_000)) {
      seen.add(monthsLeft(at, end));
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});
