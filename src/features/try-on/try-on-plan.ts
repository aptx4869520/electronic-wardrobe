import {
  hasRequiredSizes,
  layeringKindOf,
  MEASUREMENT_KEYS,
  type GarmentMeasurements,
  type LayeringKind,
} from "@/features/garments/measurements";
import { POINT_COST } from "@/features/credits/pricing";
import type { GarmentCategory } from "@/features/garments/types";
import { MANNEQUIN, type MannequinProfile } from "@/features/try-on/layering/mannequin";

// How a member's look is dressed on the barefoot mannequin (ADR 0022, 0024, 0026): in dressing
// order, one FASHN step per garment, then shoes, an accessory and a bag (each worn as its kind is,
// ADR 0047), then the backdrop is cut away. Every step runs on FASHN since 2026-11-17 (ADR 0081): the
// image models, IDM-VTON and flux-canny-dev were not for commercial use or wore pieces like a cape.
// The back view (ADR 0041) turns the finished front around in one step, so every hem stays where the
// front has it; dressing the back piece by piece let lengths drift.
// A look of tops, outerwear and trousers that all have their sizes is laid on by code for the free,
// unshaded preview (ADR 0052, 0054); its picture is FASHN's like any other.

export interface TryOnGarment {
  readonly id: string;
  readonly category: GarmentCategory;
  readonly name: string;
  // The kind of bag or accessory (ADR 0047), which decides how it is worn.
  readonly subcategory?: string | null;
  readonly color: string | null;
  readonly material: string | null;
  // Storage key of the garment's current front image; part of the cache key.
  readonly imageKey: string;
  // Flat sizes in cm (ADR 0052); with the required ones, a top or trousers is laid on for the preview.
  readonly measurements?: GarmentMeasurements | null;
}

// A piece laid on the mannequin by code (ADR 0052).
export interface LaidPiece {
  readonly garmentId: string;
  readonly imageKey: string;
  readonly kind: LayeringKind;
  readonly measurements: GarmentMeasurements;
}

export type TryOnSide = "front" | "back";
// Pictures made with FASHN only (ADR 0081): "fashn1" for every front look. Pictures made before (keys
// "classic2", "classic3", "layers2", "dress4" or none) were made with other models and are not reused.
export const FASHN_KEY_PREFIX = "fashn1|";
// Back-view looks are kept under their own key, so a look can have both pictures. "back5" since FASHN's
// Edit turns the finished front around (ADR 0081); older back pictures are not reused.
export const BACK_KEY_PREFIX = "back5|";
export const isBackKey = (key: string) => /^back\d*\|/.test(key);
// The pieces part of a key, without its version prefixes and the mannequin's name (a piece starts
// with its category and a colon, so it is never taken for one).
export const lookKeyBody = (key: string) => key.replace(/^(?:[a-z][a-z0-9~-]*\|)+/, "");

export type TryOnStep =
  | {
      // A top, bottoms or outerwear, put on by FASHN Try-On Max as a garment (ADR 0057, 0079).
      readonly kind: "dress";
      readonly garmentId: string;
      readonly imageKey: string;
      readonly region: "lower_body" | "upper_body";
      readonly description: string;
    }
  | {
      // A dress, shoes, a bag or an accessory, put on by FASHN Try-On Max with a word on how it is worn
      // (a bag last, so nothing after it moves it).
      readonly kind: "layer";
      readonly wear: "dress" | "footwear" | "bag" | "accessory";
      // For a bag or accessory: its kind (a bag without one is carried like a tote).
      readonly item?: string;
      readonly garmentId: string;
      readonly imageKey: string;
      readonly description: string;
    }
  // The clothing laid on the mannequin by code, bottom to top (ADR 0052): the preview's only step.
  | { readonly kind: "lay"; readonly pieces: readonly LaidPiece[] }
  // Back view: the finished front, turned around by FASHN's Edit.
  | { readonly kind: "turn" }
  | { readonly kind: "cutout" };

export interface TryOnPlan {
  readonly key: string;
  readonly steps: readonly TryOnStep[];
}

const ORDER: readonly GarmentCategory[] = ["bottoms", "tops", "dresses", "outerwear", "footwear", "accessories", "bags"];
const REGION: Partial<Record<GarmentCategory, "lower_body" | "upper_body">> = {
  bottoms: "lower_body",
  tops: "upper_body",
  outerwear: "upper_body",
};
const WEAR: Partial<Record<GarmentCategory, "dress" | "footwear" | "bag" | "accessory">> = {
  dresses: "dress",
  footwear: "footwear",
  accessories: "accessory",
  bags: "bag",
};

// Accessories worn in the picture (ADR 0047): each kind has a tested way of being worn. One without a
// kind, or "other" (earrings, rings, watches: too small, or nowhere to wear them), stays out.
const WORN_ACCESSORIES: ReadonlySet<string> = new Set(["hat", "scarf", "belt", "sunglasses", "necklace", "gloves"]);
const isWorn = (garment: TryOnGarment) =>
  garment.category !== "accessories" || WORN_ACCESSORIES.has(garment.subcategory ?? "");
const CARRIED: ReadonlySet<GarmentCategory> = new Set(["accessories", "bags"]);

export const TRY_ON_CATEGORIES: ReadonlySet<GarmentCategory> = new Set(ORDER);

export function describeGarment(garment: Pick<TryOnGarment, "name" | "color" | "material">): string {
  return [garment.color, garment.material, garment.name]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ")
    .slice(0, 200);
}

const sizesOf = (measurements: GarmentMeasurements) =>
  MEASUREMENT_KEYS.flatMap((key) => (measurements[key] == null ? [] : [`${key}=${measurements[key]}`])).join(",");

// The pieces laid on by code, or null when any clothing piece cannot be: a dress, a skirt or shorts,
// a bottom of no kind, or a piece without its required sizes (ADR 0052, decision 1).
function laidPieces(clothing: readonly TryOnGarment[]): LaidPiece[] | null {
  const laid: LaidPiece[] = [];
  for (const garment of clothing) {
    const kind = layeringKindOf(garment.category, garment.subcategory);
    if (!kind || !garment.measurements || !hasRequiredSizes(kind, garment.measurements)) return null;
    laid.push({ garmentId: garment.id, imageKey: garment.imageKey, kind, measurements: garment.measurements });
  }
  return laid.length ? laid : null;
}

// The key names each worn garment and the exact image it is dressed from, so the same look is
// reused and a replaced photo makes a new picture. Null when nothing here can be worn.
// `preview`: the clothing laid on by code instead (its only step), or null when it cannot be.
export function planTryOn(
  garments: readonly TryOnGarment[],
  side: TryOnSide = "front",
  mannequin: Pick<MannequinProfile, "id"> = MANNEQUIN,
  options: { readonly preview?: boolean } = {},
): TryOnPlan | null {
  const worn = ORDER.flatMap((category) => garments
    .filter((garment) => garment.category === category && isWorn(garment))
    .slice(0, 1));
  // A dress replaces the bottoms (Compose already keeps them apart; this keeps the plan sound).
  const dressed = worn.some((garment) => garment.category === "dresses")
    ? worn.filter((garment) => garment.category !== "bottoms" && garment.category !== "tops")
    : worn;
  // A bag or accessory goes on a dressed mannequin, never on its own.
  if (dressed.every((garment) => CARRIED.has(garment.category))) return null;

  // A bag's or accessory's kind is part of the key: choosing another kind makes a new picture.
  const pieces = dressed
    .map((garment) => `${garment.category}:${garment.id}@${garment.imageKey}${CARRIED.has(garment.category) && garment.subcategory ? `#${garment.subcategory}` : ""}`)
    .join("+");
  // The key names the mannequin too (ADR 0053): another body makes new pictures.
  const body = `${mannequin.id}|${pieces}`;

  if (options.preview) {
    const hasDress = dressed.some((garment) => garment.category === "dresses");
    const clothing = dressed.filter((garment) => !CARRIED.has(garment.category) && garment.category !== "footwear");
    const laid = hasDress ? null : laidPieces(clothing);
    if (!laid) return null;
    // Each laid piece's kind and sizes are part of what it looks like.
    const sized = laid.map((piece) => `${piece.garmentId}#${piece.kind}~${sizesOf(piece.measurements)}`).join("+");
    return { key: `preview|${body}|${sized}`, steps: [{ kind: "lay", pieces: laid }] };
  }

  const key = `${FASHN_KEY_PREFIX}${body}`;
  if (side === "back") return { key: `${BACK_KEY_PREFIX}${key}`, steps: [{ kind: "turn" }, { kind: "cutout" }] };

  const stepFor = (garment: TryOnGarment): TryOnStep => {
    const region = REGION[garment.category];
    return region
      ? { kind: "dress", garmentId: garment.id, imageKey: garment.imageKey, region, description: describeGarment(garment) }
      : {
          kind: "layer",
          wear: WEAR[garment.category] ?? "dress",
          garmentId: garment.id,
          imageKey: garment.imageKey,
          description: describeGarment(garment),
          ...(CARRIED.has(garment.category) ? { item: garment.subcategory ?? "tote" } : {}),
        };
  };
  return { key, steps: [...dressed.map(stepFor), { kind: "cutout" }] };
}

// What the look costs in points (ADR 0082): each step is one FASHN call, paid as it is in credits.
// The laid-on preview is free.
export function planCost(plan: TryOnPlan): number {
  return plan.steps.reduce((sum, step) => sum + (
    step.kind === "lay" ? 0
      : step.kind === "cutout" ? POINT_COST.cutout
        : step.kind === "turn" ? POINT_COST.turn
          : POINT_COST.piece
  ), 0);
}
