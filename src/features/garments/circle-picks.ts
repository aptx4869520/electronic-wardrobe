import type { Garment } from "@/features/garments/types";

// The Closet's circle holds this many pieces: the demo wardrobe's ten fill it evenly, and a ring
// of more stops being legible. The grid view always shows everything.
export const CIRCLE_LIMIT = 10;

// Each saved look a garment is in counts twice as much as opening it once.
const LOOK_WEIGHT = 2;

// The pieces to put on the circle: all of them while they fit; otherwise the ones worn in the
// most saved looks and opened most often (ties go to the newest), kept in their usual order so the
// ring does not reshuffle as counts change.
export function circlePicks(
  garments: readonly Garment[],
  lookCounts: ReadonlyMap<string, number>,
  openCounts: Readonly<Record<string, number>>,
  limit = CIRCLE_LIMIT,
): readonly Garment[] {
  if (garments.length <= limit) return garments;
  const score = (garment: Garment) =>
    (lookCounts.get(garment.id) ?? 0) * LOOK_WEIGHT + (openCounts[garment.id] ?? 0);
  const chosen = new Set(
    [...garments]
      .sort((a, b) => score(b) - score(a) || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
      .slice(0, limit)
      .map((garment) => garment.id),
  );
  return garments.filter((garment) => chosen.has(garment.id));
}

// How many saved looks each garment appears in.
export function countLooks(looks: readonly { readonly garmentIds: readonly string[] }[]): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const look of looks) {
    for (const id of new Set(look.garmentIds)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

// Opens are remembered in this browser only: a convenience for ordering, not a record.
const OPENS_KEY = "ew-closet-opens";

const NO_OPENS: Readonly<Record<string, number>> = {};
const listeners = new Set<() => void>();
let cached: { raw: string | null; counts: Readonly<Record<string, number>> } = { raw: null, counts: NO_OPENS };

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(OPENS_KEY);
  } catch {
    return null;
  }
}

// For useSyncExternalStore: the same object until the stored counts change.
export function openCountsSnapshot(): Readonly<Record<string, number>> {
  const raw = readRaw();
  if (raw === cached.raw) return cached.counts;
  let counts: Readonly<Record<string, number>> = NO_OPENS;
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    if (parsed && typeof parsed === "object") counts = parsed as Record<string, number>;
  } catch {
    // Unreadable: start again from nothing.
  }
  cached = { raw, counts };
  return counts;
}

export const serverOpenCounts = () => NO_OPENS;

export function subscribeToOpens(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function recordOpen(garmentId: string): void {
  const counts = { ...openCountsSnapshot(), [garmentId]: (openCountsSnapshot()[garmentId] ?? 0) + 1 };
  try {
    window.localStorage.setItem(OPENS_KEY, JSON.stringify(counts));
  } catch {
    // Private windows and blocked storage: the circle simply keeps its order.
  }
  for (const listener of listeners) listener();
}
