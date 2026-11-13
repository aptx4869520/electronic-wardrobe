import type { GarmentCategory } from "@/features/garments/types";

// Where each piece floats in the Closet's cloud (ADR 0073). Positions come from the piece's id, so a
// piece keeps its place between visits and when others are added or filtered out.

export interface CloudPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

// The Closet shows at most this many pieces in the cloud; more stops being legible and costs frames
// on phones. The grid view always shows everything.
export const CLOUD_LIMIT = 150;

function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

// A small seeded generator (mulberry32): the same id always draws the same numbers.
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The gap between neighbouring pieces, in scene units.
const SPACING = 1.5;

// How far out the n-th piece sits, counting from 0 at the centre: the cloud fills from the middle
// outwards at an even density (volume ∝ count), so a small wardrobe is a tight cluster and each new
// piece is added on the outside.
export function shellDistance(rank: number): number {
  return SPACING * Math.cbrt(rank);
}

// The cloud's outer radius for this many pieces (used to frame the camera).
export function cloudRadius(count: number): number {
  return Math.max(SPACING * 1.4, shellDistance(Math.max(0, count - 1)) + SPACING * 0.6);
}

// The piece's place: its distance from the centre comes from its rank (oldest first), its direction
// from its id, so it does not jump about between visits. The cloud is a little wider than tall.
export function cloudPoint(id: string, rank: number): CloudPoint {
  const draw = random(hash(id));
  const u = draw() * 2 - 1;
  const angle = draw() * Math.PI * 2;
  const along = Math.sqrt(1 - u * u);
  const distance = shellDistance(rank) * (0.92 + draw() * 0.16);
  return {
    x: along * Math.cos(angle) * distance * 1.2,
    y: u * distance * 0.9,
    // A little shallower than wide, so pieces near the middle overlap less from the front.
    z: along * Math.sin(angle) * distance * 0.7,
  };
}

// Ranks pieces oldest first (ties by id), so later additions sit further out.
export function cloudRanks(pieces: readonly { readonly id: string; readonly createdAt: string }[]): ReadonlyMap<string, number> {
  const ordered = [...pieces].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  return new Map(ordered.map((piece, rank) => [piece.id, rank]));
}

// Larger pieces read larger: long coats and dresses over tops, shoes and small things smaller.
const SIZE: Readonly<Record<GarmentCategory, number>> = {
  outerwear: 1.15, dresses: 1.15, bottoms: 1.05, tops: 0.95, footwear: 0.75, bags: 0.8, accessories: 0.65,
};

export function cloudSize(category: GarmentCategory): number {
  return SIZE[category] ?? 0.9;
}
