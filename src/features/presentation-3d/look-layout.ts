import type { GarmentCategory } from "@/features/garments/types";

// Layout of a look as floating tiers in body order (ADR 0010). Pure and framework-free so it can be
// unit-tested; the 3D component only renders what this returns.

export interface LookLayoutInput {
  readonly id: string;
  readonly category: GarmentCategory;
}

export interface LookLayoutItem {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly scale: number;
  // Index used to offset each tier's floating motion.
  readonly tier: number;
}

export interface LookLayout {
  readonly items: readonly LookLayoutItem[];
  // Lowest point of the stack, where the floor shadow sits.
  readonly floorY: number;
  // Height and width the camera must frame.
  readonly height: number;
  readonly width: number;
}

// Card size per category, in card heights. Cutouts are square images with transparent margins, so
// these are visual sizes relative to a top, not physical garment sizes.
const CARD_SCALE: Record<GarmentCategory, number> = {
  outerwear: 0.95,
  tops: 0.85,
  dresses: 1.3,
  bottoms: 1,
  footwear: 0.55,
  bags: 0.6,
  accessories: 0.45,
};

// Extra space above a tier, in card heights: trouser and dress photos run to the bottom of their
// card, so shoes right under them read as touching.
const SPACE_ABOVE: Partial<Record<GarmentCategory, number>> = { footwear: 0.14 };

// Top-to-bottom tier order. Accessories float beside the upper body instead of taking a tier.
const TIER_ORDER: readonly GarmentCategory[] = ["outerwear", "tops", "dresses", "bottoms", "footwear"];

export function layoutLook(
  garments: readonly LookLayoutInput[],
  options: { readonly tierGap: number; readonly tierDepth: number },
): LookLayout {
  const stacked = TIER_ORDER.flatMap((category) => garments.filter((garment) => garment.category === category));
  const accessories = garments.filter((garment) => garment.category === "accessories");

  const items: LookLayoutItem[] = [];
  let top = 0;
  stacked.forEach((garment, tier) => {
    const scale = CARD_SCALE[garment.category];
    if (tier > 0) top -= SPACE_ABOVE[garment.category] ?? 0;
    const centerY = top - scale / 2;
    // Alternate depth so neighbouring layers separate visibly as the look turns.
    const z = (tier % 2 === 0 ? 1 : -1) * options.tierDepth;
    items.push({ id: garment.id, position: [0, centerY, z], scale, tier });
    top -= scale + options.tierGap * scale;
  });

  const stackHeight = Math.max(-top, CARD_SCALE.accessories);
  const upperY = stacked.length > 0 ? -CARD_SCALE[stacked[0].category] / 2 : -CARD_SCALE.accessories / 2;
  accessories.forEach((garment, index) => {
    const scale = CARD_SCALE.accessories;
    const x = 0.62 + index * 0.18;
    items.push({
      id: garment.id,
      position: [x, upperY - index * scale * 0.6, -options.tierDepth * 2],
      scale,
      tier: stacked.length + index,
    });
  });

  // Centre the stack vertically around the origin so the camera can look at (0, 0, 0).
  const offset = stackHeight / 2;
  const centered = items.map((item) => ({
    ...item,
    position: [item.position[0], item.position[1] + offset, item.position[2]] as const,
  }));
  const width = accessories.length > 0 ? 1.62 + (accessories.length - 1) * 0.36 : 1;

  return { items: centered, floorY: -offset - 0.02, height: stackHeight, width };
}
