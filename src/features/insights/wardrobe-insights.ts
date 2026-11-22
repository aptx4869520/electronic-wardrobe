import type { GarmentCategory } from "@/features/garments/types";
import type { StatsGarment, WornDay } from "@/features/insights/wardrobe-stats";

// The redesigned dashboard's charts (owner, 2026-11-22): how the wardrobe grew and what it cost, what
// it is made of by value, which pieces earn their price, and whether what is owned is what is worn.
// Pure, worked out from the pieces and the calendar like wardrobe-stats; a wear is a day up to today.

export interface MonthPoint {
  readonly month: string; // YYYY-MM
  readonly added: number;
  readonly total: number; // pieces owned by the end of the month
  readonly spent: number; // the prices of the pieces added that month
}

export interface CategoryValue {
  readonly category: GarmentCategory;
  readonly count: number;
  readonly value: number;
}

export interface PricedWear {
  readonly id: string;
  readonly name: string;
  readonly category: GarmentCategory;
  readonly price: number;
  readonly wears: number;
}

export interface OwnedWorn {
  readonly category: GarmentCategory;
  readonly owned: number; // share of the pieces, 0..1
  readonly worn: number; // share of the wears, 0..1
}

export interface WearBucket {
  readonly label: string;
  readonly count: number;
}

// A piece not worn lately (ADR 0099): owned for 90 days or more and not worn in the last 90.
export interface IdlePiece {
  readonly garment: StatsGarment;
  // The last day it was worn, or null when it never was.
  readonly lastWorn: string | null;
  readonly daysIdle: number;
}

export interface WardrobeInsights {
  readonly months: readonly MonthPoint[];
  readonly categoryValues: readonly CategoryValue[];
  readonly pricedWears: readonly PricedWear[];
  readonly ownedWorn: readonly OwnedWorn[];
  readonly wearBuckets: readonly WearBucket[];
  readonly averagePrice: number | null;
  // What the pieces never worn cost together, and how many of them have a price.
  readonly idleValue: number;
  readonly idlePriced: number;
  // Of the pieces owned 90 days ago or more recently, the share worn in the last 90 days.
  readonly usedRecently: number | null;
  readonly totalWears: number;
  // Longest idle first (never worn before worn long ago).
  readonly idlePieces: readonly IdlePiece[];
}

const MONTHS_SHOWN = 12;
const RECENT_DAYS = 90;
const BUCKETS: readonly { readonly label: string; readonly from: number; readonly to: number }[] = [
  { label: "Not worn", from: 0, to: 0 },
  { label: "1–2", from: 1, to: 2 },
  { label: "3–5", from: 3, to: 5 },
  { label: "6–10", from: 6, to: 10 },
  { label: "11+", from: 11, to: Number.POSITIVE_INFINITY },
];

const dayNumber = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

// The month before or after a YYYY-MM.
function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split("-").map(Number);
  const index = year * 12 + (number - 1) + by;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export function wardrobeInsights(garments: readonly StatsGarment[], days: readonly WornDay[], today: string): WardrobeInsights {
  const ids = new Set(garments.map((garment) => garment.id));
  const wears = new Map<string, number>();
  const recentlyWorn = new Set<string>();
  const lastWorn = new Map<string, string>();
  let totalWears = 0;
  for (const entry of days) {
    if (entry.day > today) continue;
    for (const id of new Set(entry.garmentIds)) {
      if (!ids.has(id)) continue;
      wears.set(id, (wears.get(id) ?? 0) + 1);
      totalWears += 1;
      if (dayNumber(today) - dayNumber(entry.day) <= RECENT_DAYS) recentlyWorn.add(id);
      if ((lastWorn.get(id) ?? "") < entry.day) lastWorn.set(id, entry.day);
    }
  }

  // Growth and spending: the last twelve months up to this one, counting pieces added before as owned.
  const thisMonth = today.slice(0, 7);
  const firstShown = shiftMonth(thisMonth, -(MONTHS_SHOWN - 1));
  const months: MonthPoint[] = [];
  let total = garments.filter((garment) => garment.createdAt.slice(0, 7) < firstShown).length;
  for (let offset = 0; offset < MONTHS_SHOWN; offset += 1) {
    const month = shiftMonth(firstShown, offset);
    const added = garments.filter((garment) => garment.createdAt.slice(0, 7) === month);
    total += added.length;
    months.push({
      month,
      added: added.length,
      total,
      spent: added.reduce((sum, garment) => sum + (garment.purchasePrice ?? 0), 0),
    });
  }

  const byCategory = new Map<GarmentCategory, { count: number; value: number; wears: number }>();
  for (const garment of garments) {
    const current = byCategory.get(garment.category) ?? { count: 0, value: 0, wears: 0 };
    byCategory.set(garment.category, {
      count: current.count + 1,
      value: current.value + (garment.purchasePrice ?? 0),
      wears: current.wears + (wears.get(garment.id) ?? 0),
    });
  }
  const categoryValues = [...byCategory]
    .map(([category, entry]) => ({ category, count: entry.count, value: entry.value }))
    .sort((a, b) => b.value - a.value || b.count - a.count);
  const ownedWorn = [...byCategory]
    .map(([category, entry]) => ({
      category,
      owned: garments.length > 0 ? entry.count / garments.length : 0,
      worn: totalWears > 0 ? entry.wears / totalWears : 0,
    }))
    .sort((a, b) => b.owned - a.owned);

  const priced = garments.filter((garment) => garment.purchasePrice != null);
  const pricedWears = priced.map((garment) => ({
    id: garment.id,
    name: garment.name,
    category: garment.category,
    price: garment.purchasePrice as number,
    wears: wears.get(garment.id) ?? 0,
  }));
  const idle = priced.filter((garment) => !wears.has(garment.id));

  const owned90 = garments.filter((garment) => dayNumber(today) - dayNumber(garment.createdAt.slice(0, 10)) >= 0);
  return {
    months,
    categoryValues,
    pricedWears,
    ownedWorn,
    wearBuckets: BUCKETS.map((bucket) => ({
      label: bucket.label,
      count: garments.filter((garment) => {
        const count = wears.get(garment.id) ?? 0;
        return count >= bucket.from && count <= bucket.to;
      }).length,
    })),
    averagePrice: priced.length > 0 ? Math.round(priced.reduce((sum, garment) => sum + (garment.purchasePrice as number), 0) / priced.length) : null,
    idleValue: idle.reduce((sum, garment) => sum + (garment.purchasePrice as number), 0),
    idlePriced: idle.length,
    usedRecently: owned90.length > 0 && totalWears > 0 ? recentlyWorn.size / owned90.length : null,
    totalWears,
    idlePieces: garments
      .filter((garment) => dayNumber(today) - dayNumber(garment.createdAt.slice(0, 10)) >= RECENT_DAYS && !recentlyWorn.has(garment.id))
      .map((garment) => {
        const last = lastWorn.get(garment.id) ?? null;
        return { garment, lastWorn: last, daysIdle: dayNumber(today) - dayNumber(last ?? garment.createdAt.slice(0, 10)) };
      })
      .sort((a, b) => Number(a.lastWorn !== null) - Number(b.lastWorn !== null) || b.daysIdle - a.daysIdle),
  };
}
