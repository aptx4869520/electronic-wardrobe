import type { GarmentCategory } from "@/features/garments/types";

// Where each piece floats in the Closet's cloud (ADR 0073). Positions come from the piece's rank (oldest
// first) and id, so a piece keeps its place between visits; adding pieces puts them on the outside.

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

// The gap between neighbouring pieces, in scene units, for a full cloud.
const SPACING = 1.5;
// A small wardrobe spreads out more (owner, 2026-11-13): up to this much wider spacing with only a few
// pieces, easing to SPACING by FULL_FROM pieces. The camera frames the whole cloud either way, so a
// wider spacing reads as more air between pieces.
const SPARSE_EXTRA = 0.3;
const FULL_FROM = 40;

export function cloudSpacing(count: number): number {
  const sparse = Math.min(1, Math.max(0, (FULL_FROM - count) / (FULL_FROM - 5)));
  return SPACING * (1 + SPARSE_EXTRA * sparse);
}

// How far out the n-th piece sits: the cloud fills from the middle outwards at an even density
// (volume ∝ count), so a small wardrobe is a cluster and each new piece is added on the outside. The
// half-step keeps the first piece off the centre (owner, 2026-11-22): the cloud turns about its
// centre, and a piece sitting on it only spun in place while the others went round.
const OFF_CENTRE = 0.5;

export function shellDistance(rank: number, spacing = SPACING): number {
  return spacing * Math.cbrt(rank + OFF_CENTRE);
}

// The cloud's outer radius for this many pieces (used to frame the camera).
export function cloudRadius(count: number): number {
  const spacing = cloudSpacing(count);
  return Math.max(spacing * 1.4, shellDistance(Math.max(0, count - 1), spacing) + spacing * 0.6);
}

// Directions from a two-dimensional low-discrepancy sequence (R2, Roberts 2018) mapped evenly onto a
// sphere: pieces next to each other in rank point well apart, where random directions clumped.
const R2_A = 0.7548776662466927;
const R2_B = 0.5698402909980532;
const fraction = (value: number) => value - Math.floor(value);

// The piece's place: its distance and direction come from its rank (oldest first), with a small
// nudge from its id so the cloud does not look regular. The cloud is a little wider than tall.
export function cloudPoint(id: string, rank: number, count = rank + 1): CloudPoint {
  const draw = random(hash(id));
  const u = fraction(0.5 + rank * R2_A) * 2 - 1;
  const angle = (fraction(0.5 + rank * R2_B) + (draw() - 0.5) * 0.04) * Math.PI * 2;
  const along = Math.sqrt(1 - u * u);
  const distance = shellDistance(rank, cloudSpacing(count)) * (0.94 + draw() * 0.12);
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
