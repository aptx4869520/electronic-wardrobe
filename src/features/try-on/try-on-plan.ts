import {
  hasRequiredSizes,
  layeringKindOf,
  MEASUREMENT_KEYS,
  type GarmentMeasurements,
  type LayeringKind,
} from "@/features/garments/measurements";
import type { GarmentCategory } from "@/features/garments/types";
import { MANNEQUIN, type MannequinProfile } from "@/features/try-on/layering/mannequin";

// How a member's look is dressed on the barefoot mannequin (ADR 0022, 0024, 0026): in dressing
// order, one AI step per garment, then shoes, an accessory and a bag (each worn as its kind is,
// ADR 0047), then the backdrop is cut away.
// The back view (ADR 0041) turns the finished front around in one image-model step, so every hem
// stays where the front has it; dressing the back piece by piece let lengths drift.
// A look of tops, outerwear and trousers that all have their sizes is laid on by code instead and
// only shaded by a model (ADR 0052), with ADR 0026's steps kept as its fallback.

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
  // Flat sizes in cm (ADR 0052); with the required ones, a top or trousers is laid on by code.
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
// Back-view looks are kept under their own key, so a look can have both pictures. "back4" since the
// back is turned from the finished front onto a flat-footed back mannequin (2026-10-21); older back
// pictures are not reused.
export const BACK_KEY_PREFIX = "back4|";
// Looks with a dress: "dress2" drew the dress from its photo's shape rather than its name; "dress3"
// (2026-10-23) dresses them with the stronger model, which kept the hem where the cheaper one drifted
// between a mermaid hem and a straight column; "dress4" (2026-11-01, ADR 0056) dresses them with
// nano-banana-2-lite, which kept the mermaid hem and full length in the comparison. Older dress pictures
// are not reused.
export const DRESS_KEY_PREFIX = "dress4|";
// Looks laid on by code (ADR 0052); their key also names each piece's kind and sizes, so changing a
// size makes a new picture. "layers2" (2026-10-31): a top spreads over the trousers under it and is open
// at the neck where it is (ADR 0053 addenda); older laid-on pictures are not reused.
export const LAYERS_KEY_PREFIX = "layers2|";
// Classic looks whose tops and bottoms FASHN put on (ADR 0057); those IDM-VTON put on keep their
// unprefixed keys, so neither is taken for the other.
export const CLASSIC_KEY_PREFIX = "classic2|";
// Classic looks with outerwear, which FASHN puts on too since 2026-11-16 (ADR 0079): the image model
// hung a jacket over the mannequin like a cape, FASHN wears it on the shoulders. Older pictures of such
// looks are not reused; those without outerwear keep "classic2".
export const CLASSIC_OUTERWEAR_KEY_PREFIX = "classic3|";
// flux-canny-dev's seeds, in order: a picture that does not line up with the composite is redrawn.
export const SHADE_SEEDS = [42, 7, 99] as const;
export const isBackKey = (key: string) => /^back\d*\|/.test(key);
// The pieces part of a key, without its version prefixes and the mannequin's name (a piece starts
// with its category and a colon, so it is never taken for one).
export const lookKeyBody = (key: string) => key.replace(/^(?:[a-z][a-z0-9~-]*\|)+/, "");

export type TryOnStep =
  | {
      // A top or bottoms, put on by FASHN Try-On Max (ADR 0057), or IDM-VTON in its body region without a key;
      // with FASHN, outerwear too, as an upper-body piece (ADR 0079).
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
      // A sleeveless piece of outerwear (a waistcoat) is put on by the stronger image model: the default
      // one redesigned it, adding a draped lapel (2026-11-01 comparison, ADR 0056).
      readonly strong?: boolean;
      readonly garmentId: string;
      readonly imageKey: string;
      readonly description: string;
    }
  // The clothing laid on the mannequin by code, bottom to top (ADR 0052): made here, no model.
  | { readonly kind: "lay"; readonly pieces: readonly LaidPiece[] }
  // flux-canny-dev redraws the laid-on composite from its edges; only its light and shade are kept.
  // One step per seed: a picture that does not line up is redrawn with the next, and after the last
  // the look carries on from `fallback`.
  | { readonly kind: "shade"; readonly seed: number; readonly description: string }
  // Back view: the finished front, turned around by the image model.
  | { readonly kind: "turn" }
  | { readonly kind: "cutout" };

export interface TryOnPlan {
  readonly key: string;
  readonly steps: readonly TryOnStep[];
  // In a laid-on look, where ADR 0026's steps for the same pieces begin: the look goes on from here
  // when it cannot be laid on or shaded, in the same record, so it counts once.
  readonly fallback?: number;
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
export function planTryOn(
  garments: readonly TryOnGarment[],
  side: TryOnSide = "front",
  mannequin: Pick<MannequinProfile, "id"> = MANNEQUIN,
  // Whether tops and bottoms are put on by FASHN (ADR 0057) rather than IDM-VTON.
  options: { readonly fashn?: boolean } = {},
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

  const hasDress = dressed.some((garment) => garment.category === "dresses");
  const clothing = dressed.filter((garment) => !CARRIED.has(garment.category) && garment.category !== "footwear");
  const laid = hasDress ? null : laidPieces(clothing);
  // A bag's or accessory's kind is part of the key: choosing another kind makes a new picture. In a
  // laid-on look, so are each clothing piece's kind and sizes.
  const pieces = dressed
    .map((garment) => {
      const named = `${garment.category}:${garment.id}@${garment.imageKey}`;
      const piece = laid?.find((entry) => entry.garmentId === garment.id);
      if (piece) return `${named}#${piece.kind}~${sizesOf(piece.measurements)}`;
      return `${named}${CARRIED.has(garment.category) && garment.subcategory ? `#${garment.subcategory}` : ""}`;
    })
    .join("+");
  // The key names the mannequin too (ADR 0053): another body makes new pictures, and none made on the
  // old one (whose keys named none) is reused.
  const body = `${mannequin.id}|${pieces}`;
  // With FASHN, outerwear is put on as a top is (ADR 0079), worn on the shoulders over what is under it.
  const fashnOuterwear = options.fashn === true && !hasDress;
  const classicPrefix = fashnOuterwear && dressed.some((garment) => garment.category === "outerwear")
    ? CLASSIC_OUTERWEAR_KEY_PREFIX
    : CLASSIC_KEY_PREFIX;
  const key = hasDress
    ? `${DRESS_KEY_PREFIX}${body}`
    : laid ? `${LAYERS_KEY_PREFIX}${body}` : options.fashn ? `${classicPrefix}${body}` : body;
  if (side === "back") return { key: `${BACK_KEY_PREFIX}${key}`, steps: [{ kind: "turn" }, { kind: "cutout" }] };

  const stepFor = (garment: TryOnGarment): TryOnStep => {
    const region = REGION[garment.category] ?? (fashnOuterwear && garment.category === "outerwear" ? "upper_body" : undefined);
    return region
      ? { kind: "dress", garmentId: garment.id, imageKey: garment.imageKey, region, description: describeGarment(garment) }
      : {
          kind: "layer",
          wear: WEAR[garment.category] ?? "outerwear",
          garmentId: garment.id,
          imageKey: garment.imageKey,
          description: describeGarment(garment),
          ...(CARRIED.has(garment.category) ? { item: garment.subcategory ?? "tote" } : {}),
          ...(garment.category === "outerwear" && garment.subcategory === "sleeveless" ? { strong: true } : {}),
        };
  };
  const steps: TryOnStep[] = [...dressed.map(stepFor), { kind: "cutout" }];
  if (!laid) return { key, steps };

  // Laid on, shaded, then shoes, an accessory and a bag as before; ADR 0026's steps follow as the fallback.
  const description = [...clothing].reverse().map(describeGarment).join(" over ");
  const layered: TryOnStep[] = [
    { kind: "lay", pieces: laid },
    ...SHADE_SEEDS.map((seed): TryOnStep => ({ kind: "shade", seed, description })),
    ...dressed.filter((garment) => !clothing.includes(garment)).map(stepFor),
    { kind: "cutout" },
  ];
  return { key, steps: [...layered, ...steps], fallback: layered.length };
}
