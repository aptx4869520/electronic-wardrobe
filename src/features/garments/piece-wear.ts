// How often each piece was worn (owner, 2026-11-23), for the line in the middle of the closet list:
// a day counts when it is today or earlier on the calendar; a later day is only a plan.

export interface WornDayLike {
  readonly day: string; // YYYY-MM-DD
  readonly garmentIds: readonly string[];
}

export interface PieceWear {
  readonly wears: number;
  readonly lastWorn: string | null;
}

export function wearByPiece(days: readonly WornDayLike[], today: string): ReadonlyMap<string, PieceWear> {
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

// Whole units per wear, or null without a price or a wear.
export function perWear(price: number | undefined, wears: number): number | null {
  return price != null && wears > 0 ? Math.round(price / wears) : null;
}
