import { describe, expect, it } from "vitest";
import { colorFamily, wardrobeStats, type StatsGarment } from "@/features/insights/wardrobe-stats";

const piece = (id: string, extra: Partial<StatsGarment> = {}): StatsGarment => ({
  id,
  name: id,
  category: "tops",
  imageUrl: `/${id}.png`,
  createdAt: "2026-09-01T00:00:00.000Z",
  ...extra,
});

describe("wardrobeStats", () => {
  const garments = [
    piece("boots", { category: "footwear", color: "Black", brand: "Guidi", purchasePrice: 18000, styles: ["avant-garde"] }),
    piece("coat", { category: "outerwear", color: "Black", brand: "guidi ", purchasePrice: 30000, styles: ["minimal"] }),
    piece("shirt", { color: "White", brand: "Uniqlo", styles: ["minimal"] }),
    piece("old", { color: "Ink blue", createdAt: "2026-01-01T00:00:00.000Z" }),
  ];
  const days = [
    { day: "2026-10-01", garmentIds: ["boots", "coat"] },
    { day: "2026-10-10", garmentIds: ["boots", "shirt", "gone"] },
    { day: "2026-09-20", garmentIds: ["boots"] },
    // A plan, not a wear.
    { day: "2026-10-30", garmentIds: ["shirt"] },
  ];
  const stats = wardrobeStats(garments, days, "2026-10-23");

  it("counts wears from the calendar up to today, ignoring plans and deleted pieces", () => {
    expect(stats.loggedDays).toBe(3);
    expect(stats.mostWorn.map((p) => [p.garment.id, p.wears])).toEqual([["boots", 3], ["coat", 1], ["shirt", 1]]);
    expect(stats.leastWorn[0]).toMatchObject({ wears: 0, garment: { id: "old" } });
    expect(stats.wornThisMonth).toBe(3);
  });

  it("finds pieces unused for six months, and works out value and cost per wear", () => {
    expect(stats.unusedSixMonths).toBe(1);
    expect(stats.totalValue).toBe(48000);
    expect(stats.pricedItems).toBe(2);
    expect(stats.costPerWear.map((p) => [p.garment.id, p.perWear])).toEqual([["boots", 6000], ["coat", 30000]]);
  });

  it("shares categories, colour families, brands (merged by spelling) and styles, and sums it up", () => {
    expect(stats.colors.map((s) => [s.key, s.count])).toEqual([["black", 2], ["blue", 1], ["white", 1]]);
    expect(stats.brands).toEqual([
      { key: "Guidi", count: 2, share: 2 / 3 },
      { key: "Uniqlo", count: 1, share: 1 / 3 },
    ]);
    expect(stats.styles.map((s) => [s.key, s.count])).toEqual([["minimal", 2], ["avant-garde", 1]]);
    expect(stats.styledItems).toBe(3);
    expect(stats.summary).toEqual(["Monochrome", "minimal", "avant-garde"]);
  });

  it("has nothing to say about an empty wardrobe", () => {
    const empty = wardrobeStats([], [], "2026-10-23");
    expect(empty).toMatchObject({ totalItems: 0, mostWorn: [], costPerWear: [], summary: [] });
  });
});

describe("colorFamily", () => {
  it("reads the family from free text, the last family word winning", () => {
    expect(colorFamily("Ink blue")).toBe("blue");
    expect(colorFamily("Acid green")).toBe("green");
    expect(colorFamily("Bone")).toBe("white");
    expect(colorFamily("Graphite")).toBe("grey");
    expect(colorFamily("Silver")).toBe("grey");
    expect(colorFamily(undefined)).toBe("other");
    expect(colorFamily("Teal-ish mystery")).toBe("blue");
  });

  it("counts a member's own style without case, shown as first written", () => {
    const own = wardrobeStats([
      piece("a", { styles: ["Y2K"] }),
      piece("b", { styles: ["y2k"] }),
      piece("c", { styles: ["minimal"] }),
    ], [], "2026-10-23");
    expect(own.styles).toEqual([
      { key: "Y2K", count: 2, share: 2 / 3 },
      { key: "minimal", count: 1, share: 1 / 3 },
    ]);
  });
});
