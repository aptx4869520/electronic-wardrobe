import type { Garment } from "@/features/garments/types";

// The closet's written list (ADR 0099) as a table: what each piece cost, how often it was worn, and
// when last. A day counts as worn when it is today or earlier; a later day is only a plan.

export interface WornDayLike {
  readonly day: string; // YYYY-MM-DD
  readonly garmentIds: readonly string[];
}

export interface PieceWearRow {
  readonly wears: number;
  readonly lastWorn: string | null;
}

export function wearByPiece(days: readonly WornDayLike[], today: string): ReadonlyMap<string, PieceWearRow> {
  const out = new Map<string, { wears: number; lastWorn: string | null }>();
  for (const entry of days) {
    if (entry.day > today) continue;
    for (const id of new Set(entry.garmentIds)) {
      const row = out.get(id) ?? { wears: 0, lastWorn: null };
      row.wears += 1;
      if (row.lastWorn === null || entry.day > row.lastWorn) row.lastWorn = entry.day;
      out.set(id, row);
    }
  }
  return out;
}

export const LIST_SORTS = ["name", "category", "wears", "perWear", "lastWorn", "price"] as const;
export type ListSort = (typeof LIST_SORTS)[number];

// Whole dollars per wear, or null without a price or a wear.
export function perWear(price: number | undefined, wears: number): number | null {
  return price != null && wears > 0 ? Math.round(price / wears) : null;
}

// Sorted copy. Pieces missing the value go last whichever way it runs; ties keep the closet's order.
export function sortPieces(
  garments: readonly Garment[],
  wear: ReadonlyMap<string, PieceWearRow>,
  sort: ListSort,
  descending: boolean,
): readonly Garment[] {
  const value = (garment: Garment): string | number | null => {
    const row = wear.get(garment.id);
    switch (sort) {
      case "name": return garment.name.toLowerCase();
      case "category": return garment.category;
      case "wears": return row?.wears ?? 0;
      case "perWear": return perWear(garment.purchasePrice, row?.wears ?? 0);
      case "lastWorn": return row?.lastWorn ?? null;
      case "price": return garment.purchasePrice ?? null;
    }
  };
  return garments
    .map((garment, index) => ({ garment, index, key: value(garment) }))
    .sort((a, b) => {
      if (a.key === null || b.key === null) return a.key === b.key ? a.index - b.index : a.key === null ? 1 : -1;
      const order = a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
      return (descending ? -order : order) || a.index - b.index;
    })
    .map((entry) => entry.garment);
}
