import type { GarmentCategory } from "@/features/garments/types";

// How a member's look is dressed on the barefoot mannequin (ADR 0022, 0024, 0026): in dressing
// order, one AI step per garment, shoes last, then the backdrop is cut away. Accessories are not worn.
// The back view (ADR 0041) turns the finished front around in one image-model step, so every hem
// stays where the front has it; dressing the back piece by piece let lengths drift.

export interface TryOnGarment {
  readonly id: string;
  readonly category: GarmentCategory;
  readonly name: string;
  readonly color: string | null;
  readonly material: string | null;
  // Storage key of the garment's current front image; part of the cache key.
  readonly imageKey: string;
}

export type TryOnSide = "front" | "back";
// Back-view looks are kept under their own key, so a look can have both pictures. "back4" since the
// back is turned from the finished front onto a flat-footed back mannequin (2026-10-21); older back
// pictures are not reused.
export const BACK_KEY_PREFIX = "back4|";
// Looks with a dress, since the dress is drawn from its photo's shape rather than its name
// (2026-10-23: a "Column Dress" with a mermaid hem came out straight); older dress pictures are not
// reused.
export const DRESS_KEY_PREFIX = "dress2|";
export const isBackKey = (key: string) => /^back\d*\|/.test(key);
// The pieces part of a key, without its version prefixes.
export const lookKeyBody = (key: string) => key.replace(/^(?:[a-z]+\d*\|)+/, "");

export type TryOnStep =
  | {
      // IDM-VTON paints the garment into its body region.
      readonly kind: "dress";
      readonly garmentId: string;
      readonly imageKey: string;
      readonly region: "lower_body" | "upper_body";
      readonly description: string;
    }
  | {
      // An instruction-following image model puts on a dress (IDM-VTON cuts maxi dresses off at the
      // knee), layers outerwear over the outfit (worn open), or puts shoes on the bare feet.
      readonly kind: "layer";
      readonly wear: "dress" | "outerwear" | "footwear";
      readonly garmentId: string;
      readonly imageKey: string;
      readonly description: string;
    }
  // Back view: the finished front, turned around by the image model.
  | { readonly kind: "turn" }
  | { readonly kind: "cutout" };

export interface TryOnPlan {
  readonly key: string;
  readonly steps: readonly TryOnStep[];
}

const ORDER: readonly GarmentCategory[] = ["bottoms", "tops", "dresses", "outerwear", "footwear"];
const REGION: Partial<Record<GarmentCategory, "lower_body" | "upper_body">> = {
  bottoms: "lower_body",
  tops: "upper_body",
};
const WEAR: Partial<Record<GarmentCategory, "dress" | "outerwear" | "footwear">> = {
  dresses: "dress",
  outerwear: "outerwear",
  footwear: "footwear",
};

export const TRY_ON_CATEGORIES: ReadonlySet<GarmentCategory> = new Set(ORDER);

export function describeGarment(garment: Pick<TryOnGarment, "name" | "color" | "material">): string {
  return [garment.color, garment.material, garment.name]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ")
    .slice(0, 200);
}

// The key names each worn garment and the exact image it is dressed from, so the same look is
// reused and a replaced photo makes a new picture. Null when nothing here can be worn.
export function planTryOn(garments: readonly TryOnGarment[], side: TryOnSide = "front"): TryOnPlan | null {
  const worn = ORDER.flatMap((category) => garments.filter((garment) => garment.category === category).slice(0, 1));
  // A dress replaces the bottoms (Compose already keeps them apart; this keeps the plan sound).
  const dressed = worn.some((garment) => garment.category === "dresses")
    ? worn.filter((garment) => garment.category !== "bottoms" && garment.category !== "tops")
    : worn;
  if (dressed.length === 0) return null;

  const pieces = dressed.map((garment) => `${garment.category}:${garment.id}@${garment.imageKey}`).join("+");
  const key = dressed.some((garment) => garment.category === "dresses") ? `${DRESS_KEY_PREFIX}${pieces}` : pieces;
  if (side === "back") return { key: `${BACK_KEY_PREFIX}${key}`, steps: [{ kind: "turn" }, { kind: "cutout" }] };

  const steps: TryOnStep[] = dressed.map((garment): TryOnStep => {
    const region = REGION[garment.category];
    return region
      ? { kind: "dress", garmentId: garment.id, imageKey: garment.imageKey, region, description: describeGarment(garment) }
      : {
          kind: "layer",
          wear: WEAR[garment.category] ?? "outerwear",
          garmentId: garment.id,
          imageKey: garment.imageKey,
          description: describeGarment(garment),
        };
  });
  steps.push({ kind: "cutout" });
  return { key, steps };
}
