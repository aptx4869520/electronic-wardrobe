import type { GarmentCategory } from "@/features/garments/types";

// How a member's look is dressed on the barefoot mannequin (ADR 0022, 0024, 0026): in dressing
// order, one AI step per garment, shoes last, then the backdrop is cut away. Accessories are not worn.
// The back view (ADR 0041) dresses the mannequin seen from behind, every piece by the image model
// (IDM-VTON only knows people facing it), from each piece's back photo where there is one.

export interface TryOnGarment {
  readonly id: string;
  readonly category: GarmentCategory;
  readonly name: string;
  readonly color: string | null;
  readonly material: string | null;
  // Storage key of the image the garment is dressed from (its front, or for the back view its
  // back photo when it has one); part of the cache key.
  readonly imageKey: string;
  // Back view only: true when the piece has no back photo and its front stands in.
  readonly frontForBack?: boolean;
}

export type TryOnSide = "front" | "back";
// Back-view looks are kept under their own key, so a look can have both pictures. "back2" since
// the back is matched to the finished front (2026-10-21); older "back|" pictures are not reused.
export const BACK_KEY_PREFIX = "back2|";
export const isBackKey = (key: string) => /^back\d*\|/.test(key);
export const lookKeyBody = (key: string) => key.replace(/^back\d*\|/, "");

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
  | {
      // Back view: the image model dresses the mannequin seen from behind.
      readonly kind: "back";
      readonly category: GarmentCategory;
      readonly garmentId: string;
      readonly imageKey: string;
      readonly description: string;
      readonly frontForBack: boolean;
    }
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

  const steps: TryOnStep[] = dressed.map((garment): TryOnStep => {
    if (side === "back") {
      return {
        kind: "back",
        category: garment.category,
        garmentId: garment.id,
        imageKey: garment.imageKey,
        description: describeGarment(garment),
        frontForBack: garment.frontForBack ?? false,
      };
    }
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
  const key = dressed.map((garment) => `${garment.category}:${garment.id}@${garment.imageKey}`).join("+");
  return { key: side === "back" ? `${BACK_KEY_PREFIX}${key}` : key, steps };
}
