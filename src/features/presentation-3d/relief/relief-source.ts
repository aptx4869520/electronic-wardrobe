import type { GarmentCategory } from "@/features/garments/types";
import type { ReliefShape } from "@/features/presentation-3d/relief/relief-geometry";

// What the browser needs to build one garment's relief (ADR 0025): its stored cutouts and, when
// the upload produced them, their depth maps. Nothing 3D is stored; the shape is rebuilt from these.
export interface ReliefSource {
  readonly key: string;
  readonly category: GarmentCategory;
  // Real length in metres when known (the demo garments); otherwise the category's.
  readonly height?: number;
  readonly front: string;
  readonly back?: string;
  readonly frontDepth?: string;
  readonly backDepth?: string;
  // Overrides the category's relief shape (the dressed figure in AR, ADR 0042).
  readonly shape?: ReliefShape;
}

// A dressed mannequin as one relief: thinner for its height than any single piece.
export const FIGURE_SHAPE: ReliefShape = { thickness: 0.07, rounding: 0.05, fold: 0.05 };
export const FIGURE_HEIGHT = 1.78;

// Real-world height (metres) a garment of each kind is shown at, since a photo carries no scale,
// and its relief shape (shares of that height). Tops and bottoms match the hand-tuned demo
// reliefs (ADR 0019); the rest are first estimates. Accessories sit beside the legs, as the demo bag.
export const RELIEF_CATEGORY: Readonly<Record<GarmentCategory, {
  readonly height: number;
  readonly shape: ReliefShape;
  readonly beside?: number;
}>> = {
  tops: { height: 0.68, shape: { thickness: 0.085, rounding: 0.1, fold: 0.05 } },
  outerwear: { height: 0.8, shape: { thickness: 0.09, rounding: 0.11, fold: 0.05 } },
  dresses: { height: 1.1, shape: { thickness: 0.06, rounding: 0.08, fold: 0.04 } },
  bottoms: { height: 1.0, shape: { thickness: 0.05, rounding: 0.06, fold: 0.035 } },
  footwear: { height: 0.14, shape: { thickness: 0.3, rounding: 0.3, fold: 0.03 } },
  accessories: { height: 0.36, shape: { thickness: 0.18, rounding: 0.2, fold: 0.03 }, beside: 0.42 },
};
