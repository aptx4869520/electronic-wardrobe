import type { GarmentCategory } from "@/features/garments/types";

// How a member's look is dressed on the barefoot mannequin (ADR 0022, 0024, 0026): in dressing
// order, one AI step per garment, then shoes, an accessory and a bag (each worn as its kind is,
// ADR 0047), then the backdrop is cut away.
// The back view (ADR 0041) turns the finished front around in one image-model step, so every hem
// stays where the front has it; dressing the back piece by piece let lengths drift.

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
}

export type TryOnSide = "front" | "back";
// Back-view looks are kept under their own key, so a look can have both pictures. "back4" since the
// back is turned from the finished front onto a flat-footed back mannequin (2026-10-21); older back
// pictures are not reused.
export const BACK_KEY_PREFIX = "back4|";
// Looks with a dress: "dress2" drew the dress from its photo's shape rather than its name; "dress3"
// (2026-10-23) dresses them with the stronger model, which kept the hem where the cheaper one drifted
// between a mermaid hem and a straight column. Older dress pictures are not reused.
export const DRESS_KEY_PREFIX = "dress3|";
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
      // knee), layers outerwear over the outfit (worn open), puts shoes on the bare feet, or hangs a
      // bag from the hand (last, so nothing after it moves it).
      readonly kind: "layer";
      readonly wear: "dress" | "outerwear" | "footwear" | "bag" | "accessory";
      // For a bag or accessory: its kind (a bag without one is carried like a tote).
      readonly item?: string;
      // In a look with a dress, every step uses the stronger image model: with the cheaper one the dress
      // came out straight in some runs, and the shoe step reshaped a hem the dress step had right.
      readonly strong?: boolean;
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

const ORDER: readonly GarmentCategory[] = ["bottoms", "tops", "dresses", "outerwear", "footwear", "accessories", "bags"];
const REGION: Partial<Record<GarmentCategory, "lower_body" | "upper_body">> = {
  bottoms: "lower_body",
  tops: "upper_body",
};
const WEAR: Partial<Record<GarmentCategory, "dress" | "outerwear" | "footwear" | "bag" | "accessory">> = {
  dresses: "dress",
  outerwear: "outerwear",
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

// The key names each worn garment and the exact image it is dressed from, so the same look is
// reused and a replaced photo makes a new picture. Null when nothing here can be worn.
export function planTryOn(garments: readonly TryOnGarment[], side: TryOnSide = "front"): TryOnPlan | null {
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
  const hasDress = dressed.some((garment) => garment.category === "dresses");
  const key = hasDress ? `${DRESS_KEY_PREFIX}${pieces}` : pieces;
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
          ...(CARRIED.has(garment.category) ? { item: garment.subcategory ?? "tote" } : {}),
          ...(hasDress ? { strong: true } : {}),
        };
  });
  steps.push({ kind: "cutout" });
  return { key, steps };
}
