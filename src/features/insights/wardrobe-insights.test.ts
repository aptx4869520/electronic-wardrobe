import { describe, expect, it } from "vitest";
import { wardrobeInsights } from "@/features/insights/wardrobe-insights";
import type { StatsGarment } from "@/features/insights/wardrobe-stats";

const piece = (id: string, extra: Partial<StatsGarment> = {}): StatsGarment => ({
  id,
  name: id,
  category: "tops",
  imageUrl: `/${id}.png`,
  createdAt: "2026-09-01T00:00:00.000Z",
  ...extra,
});

describe("wardrobeInsights (2026-11-22)", () => {
  const garments = [
    piece("coat", { category: "outerwear", purchasePrice: 30000, createdAt: "2026-10-05T00:00:00.000Z" }),
    piece("boots", { category: "footwear", purchasePrice: 18000 }),
    piece("shirt", { purchasePrice: 1200 }),
    piece("old", { createdAt: "2025-06-01T00:00:00.000Z" }),
  ];
  const days = [
    { day: "2026-10-01", garmentIds: ["boots", "shirt"] },
    { day: "2026-10-10", garmentIds: ["boots", "gone"] },
    { day: "2026-12-01", garmentIds: ["coat"] }, // a plan
  ];
  const insights = wardrobeInsights(garments, days, "2026-11-22");

  it("follows twelve months of growth and spending, counting older pieces as owned from the start", () => {
    expect(insights.months).toHaveLength(12);
    expect(insights.months[0]).toMatchObject({ month: "2025-12", total: 1, added: 0 });
    expect(insights.months.find((m) => m.month === "2026-09")).toMatchObject({ added: 2, spent: 19200, total: 3 });
    expect(insights.months.at(-1)).toMatchObject({ month: "2026-11", total: 4 });
  });

  it("sums value by category, most valuable first", () => {
    expect(insights.categoryValues.map((entry) => [entry.category, entry.value])).toEqual([
      ["outerwear", 30000], ["footwear", 18000], ["tops", 1200],
    ]);
  });

  it("compares the share of pieces with the share of wears", () => {
    const tops = insights.ownedWorn.find((entry) => entry.category === "tops");
    expect(tops).toMatchObject({ owned: 0.5, worn: 1 / 3 });
    expect(insights.totalWears).toBe(3);
  });

  it("buckets pieces by wears and prices what has never been worn", () => {
    expect(insights.wearBuckets.map((bucket) => bucket.count)).toEqual([2, 2, 0, 0, 0]);
    expect(insights.idleValue).toBe(30000);
    expect(insights.idlePriced).toBe(1);
    expect(insights.averagePrice).toBe(16400);
  });

  it("plots priced pieces by price and wears", () => {
    expect(insights.pricedWears.find((entry) => entry.id === "boots")).toMatchObject({ price: 18000, wears: 2 });
  });

  it("lists pieces owned 90 days and not worn in them, never-worn first (ADR 0099)", () => {
    const more = wardrobeInsights(
      [...garments, piece("jacket", { createdAt: "2026-01-01T00:00:00.000Z" })],
      [...days, { day: "2026-03-01", garmentIds: ["jacket"] }],
      "2026-11-22",
    );
    // boots and shirt are under 90 days old; coat is newer still.
    expect(more.idlePieces.map((idle) => [idle.garment.id, idle.lastWorn, idle.daysIdle])).toEqual([
      ["old", null, 539],
      ["jacket", "2026-03-01", 266],
    ]);
  });

  it("counts a piece from the day it was bought when that is written down (ADR 0099)", () => {
    const bought = wardrobeInsights([piece("bag", { purchasePrice: 5000, purchasedOn: "2026-02-10", createdAt: "2026-11-01T00:00:00.000Z" })], [], "2026-11-22");
    expect(bought.months.find((month) => month.month === "2026-02")).toMatchObject({ added: 1, spent: 5000 });
    expect(bought.months.find((month) => month.month === "2026-11")).toMatchObject({ added: 0 });
    expect(bought.idlePieces.map((idle) => idle.garment.id)).toEqual(["bag"]);
  });

  it("says nothing about recent use before any wear", () => {
    expect(wardrobeInsights(garments, [], "2026-11-22").usedRecently).toBeNull();
  });
});
