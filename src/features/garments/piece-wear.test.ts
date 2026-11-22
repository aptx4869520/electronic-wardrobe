import { describe, expect, it } from "vitest";
import { perWear, wearByPiece } from "@/features/garments/piece-wear";

describe("how often a piece was worn", () => {
  const days = [
    { day: "2026-11-01", garmentIds: ["a", "b"] },
    { day: "2026-11-10", garmentIds: ["a", "a"] },
    { day: "2026-12-01", garmentIds: ["a", "c"] }, // a plan, after today
  ];

  it("counts worn days up to today, once a day, with the last one", () => {
    const wear = wearByPiece(days, "2026-11-23");
    expect(wear.get("a")).toEqual({ wears: 2, lastWorn: "2026-11-10" });
    expect(wear.get("b")).toEqual({ wears: 1, lastWorn: "2026-11-01" });
    expect(wear.has("c")).toBe(false);
  });

  it("works out cost per wear only with a price and a wear", () => {
    expect(perWear(3000, 4)).toBe(750);
    expect(perWear(undefined, 4)).toBeNull();
    expect(perWear(3000, 0)).toBeNull();
  });
});
