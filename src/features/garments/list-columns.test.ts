import { describe, expect, it } from "vitest";
import { perWear, sortPieces, wearByPiece } from "@/features/garments/list-columns";
import type { Garment } from "@/features/garments/types";

const piece = (id: string, name: string, purchasePrice?: number): Garment => ({
  id, name, purchasePrice, ownerId: "o", category: "tops", imageUrl: "", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
});

describe("closet list columns", () => {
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

  it("sorts with missing values last in either direction", () => {
    const pieces = [piece("a", "Coat", 3000), piece("b", "Belt"), piece("c", "Shirt", 900)];
    const wear = wearByPiece(days, "2026-11-23");
    expect(sortPieces(pieces, wear, "price", false).map((g) => g.id)).toEqual(["c", "a", "b"]);
    expect(sortPieces(pieces, wear, "price", true).map((g) => g.id)).toEqual(["a", "c", "b"]);
    expect(sortPieces(pieces, wear, "name", false).map((g) => g.id)).toEqual(["b", "a", "c"]);
    expect(sortPieces(pieces, wear, "wears", true).map((g) => g.id)).toEqual(["a", "b", "c"]);
  });
});
