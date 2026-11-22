import { describe, expect, it } from "vitest";
import { purchaseDate } from "@/features/garments/purchase-date";

describe("purchase date (ADR 0099)", () => {
  const today = new Date("2026-11-22T10:00:00Z");
  it("keeps a real day that has passed, and reads empty as no date", () => {
    expect(purchaseDate("2026-03-14", today)).toBe("2026-03-14");
    expect(purchaseDate("2026-11-23", today)).toBe("2026-11-23"); // a day's grace for time zones
    expect(purchaseDate("", today)).toBeNull();
    expect(purchaseDate(undefined, today)).toBeNull();
  });
  it("refuses what is not a day, a day that does not exist, or one far ahead", () => {
    expect(purchaseDate("2026-02-30", today)).toBeUndefined();
    expect(purchaseDate("14/03/2026", today)).toBeUndefined();
    expect(purchaseDate("1899-12-31", today)).toBeUndefined();
    expect(purchaseDate("2026-12-01", today)).toBeUndefined();
    expect(purchaseDate(20260314, today)).toBeUndefined();
  });
});
