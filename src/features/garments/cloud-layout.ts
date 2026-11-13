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

// The cloud grows with the wardrobe so its density stays about the same: radius ∝ cube root of count.
export function cloudRadius(count: number): number {
  return 1.25 * Math.cbrt(Math.max(4, count));
}

// A point inside an ellipsoid a little wider than tall, filled evenly (uniform in volume).
export function cloudPoint(id: string, radius: number): CloudPoint {
  const draw = random(hash(id));
  const u = draw() * 2 - 1;
  const angle = draw() * Math.PI * 2;
  const along = Math.sqrt(1 - u * u);
  const distance = radius * Math.cbrt(draw());
  return {
    x: along * Math.cos(angle) * distance * 1.25,
    y: u * distance * 0.9,
    z: along * Math.sin(angle) * distance,
  };
}

// Larger pieces read larger: long coats and dresses over tops, shoes and small things smaller.
const SIZE: Readonly<Record<GarmentCategory, number>> = {
  outerwear: 1.15, dresses: 1.15, bottoms: 1.05, tops: 0.95, footwear: 0.75, bags: 0.8, accessories: 0.65,
};

export function cloudSize(category: GarmentCategory): number {
  return SIZE[category] ?? 0.9;
}
