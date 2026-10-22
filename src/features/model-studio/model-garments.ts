import type { Garment, GarmentCategory } from "@/features/garments/types";
import type { ReliefSource } from "@/features/presentation-3d/relief/relief-source";
import { mockGarments } from "@/mocks/garments";

// The Model studio shows 3D garments generated from the demo wardrobe's photos (TRELLIS on
// Replicate) on an invisible body: each garment is scaled to a real-world size and placed, never
// reshaped, and shows its own front and back photos (ADR 0015, 0016). Shoes, bottoms and the upper
// body are stacked with a gap so they never cross; a top or dress worn with outerwear is laid
// behind it and offset sideways, and visitors can resize any piece (ADR 0017, 0018, 0021). The pipeline and its scripts live outside
// the repository in ~/Git/electronic-wardrobe-assets; this module only describes the exported files
// in public/models.

export type ModelSlot = "outer" | "top" | "dress" | "bottom" | "shoes" | "bag";

export const MODEL_SLOTS: readonly { readonly slot: ModelSlot; readonly label: string }[] = [
  { slot: "outer", label: "Outer" },
  { slot: "top", label: "Tops" },
  { slot: "dress", label: "Dresses" },
  { slot: "bottom", label: "Bottoms" },
  { slot: "shoes", label: "Shoes" },
  { slot: "bag", label: "Bags" },
];

// `height` (metres): clothing is shown as a photo relief built in the browser from its front and
// back cutouts and depth maps (ADR 0025, 0028), at its real length; the generated models of
// clothing showed shards and dark streaks. Shoes and the bag keep their generated models.
const MODEL_FILES: Readonly<Record<string, { slot: ModelSlot; file: string; height?: number }>> = {
  garment_black_wool_coat: { slot: "outer", file: "black-wool-coat", height: 1.1 },
  garment_slate_blazer: { slot: "outer", file: "slate-blazer", height: 0.74 },
  garment_white_poplin_shirt: { slot: "top", file: "white-poplin-shirt", height: 0.74 },
  garment_acid_knit: { slot: "top", file: "acid-rib-knit", height: 0.66 },
  garment_column_dress: { slot: "dress", file: "column-dress", height: 1.3 },
  garment_graphite_trousers: { slot: "bottom", file: "graphite-trousers", height: 1.04 },
  garment_ink_denim: { slot: "bottom", file: "ink-denim", height: 1.04 },
  garment_square_boots: { slot: "shoes", file: "square-toe-boots" },
  garment_mesh_trainers: { slot: "shoes", file: "mesh-trainers" },
  garment_structural_tote: { slot: "bag", file: "structural-tote" },
};

export interface ModelGarment {
  readonly id: string;
  readonly slot: ModelSlot;
  readonly file: string;
  readonly height?: number;
  readonly name: string;
  readonly brand?: string;
  readonly season?: string;
  readonly imageUrl: string;
}

export const MODEL_GARMENTS: readonly ModelGarment[] = mockGarments.flatMap((garment) => {
  const model = MODEL_FILES[garment.id];
  return model
    ? [{
        id: garment.id,
        slot: model.slot,
        file: model.file,
        height: model.height,
        name: garment.name,
        brand: garment.brand,
        season: garment.season,
        imageUrl: garment.imageUrl,
      }]
    : [];
});

const BY_ID = new Map(MODEL_GARMENTS.map((garment) => [garment.id, garment]));


export function garmentModelUrl(garment: ModelGarment): string {
  return `/models/garments/${garment.file}.glb`;
}

// 2D try-on (ADR 0022, 0024, 0026): a picture of the look worn by a faceless barefoot display
// mannequin, made offline in dressing order: bottoms and tops with IDM-VTON, then dresses,
// outerwear and shoes with an instruction-following image model. These demo pictures carry no bag
// (members' try-ons do, ADR 0026 addendum). Every
// clothing combination exists; with shoes, only the demo's saved looks do.
export const TRY_ON_SLOTS: readonly ModelSlot[] = ["bottom", "top", "dress", "outer", "shoes"];

export function tryOnImageUrl(look: ModelLook): string {
  const parts = TRY_ON_SLOTS.flatMap((slot) => {
    const garment = look[slot] ? BY_ID.get(look[slot]) : undefined;
    return garment ? [`${slot}-${garment.file}`] : [];
  });
  return `/tryon/${parts.join("__") || "base"}.webp`;
}

// Dressing order, innermost first. The viewer lets an outer layer win where it and an inner
// layer cross by a few centimetres, as cloth worn on top would cover it.
export const LAYER: Readonly<Record<ModelSlot, number>> = {
  shoes: 0,
  bottom: 1,
  top: 2,
  dress: 2,
  outer: 3,
  bag: 4,
};

// One garment per slot. A dress replaces tops and bottoms, and either of those replaces a dress.
export type ModelLook = Partial<Record<ModelSlot, string>>;

const EXCLUDES: Partial<Record<ModelSlot, readonly ModelSlot[]>> = {
  dress: ["top", "bottom"],
  top: ["dress"],
  bottom: ["dress"],
};

export function toggleGarment(look: ModelLook, garmentId: string): ModelLook {
  const garment = BY_ID.get(garmentId);
  if (!garment) return look;
  if (look[garment.slot] === garmentId) {
    const next = { ...look };
    delete next[garment.slot];
    return next;
  }
  const next: ModelLook = { ...look, [garment.slot]: garmentId };
  for (const slot of EXCLUDES[garment.slot] ?? []) delete next[slot];
  return next;
}

export function lookGarments(look: ModelLook): ModelGarment[] {
  return MODEL_SLOTS.flatMap(({ slot }) => {
    const id = look[slot];
    const garment = id ? BY_ID.get(id) : undefined;
    return garment ? [garment] : [];
  });
}

// URL form: "?look=garment_a,garment_b". Unknown IDs and slot conflicts are dropped.
export function encodeLook(look: ModelLook): string {
  return lookGarments(look).map((garment) => garment.id).join(",");
}

export function decodeLook(value: string | null | undefined): ModelLook {
  let look: ModelLook = {};
  for (const id of (value ?? "").split(",").map((part) => part.trim()).filter(Boolean).slice(0, MODEL_SLOTS.length)) {
    if (BY_ID.has(id) && !lookGarments(look).some((garment) => garment.id === id)) look = toggleGarment(look, id);
  }
  return look;
}

// The outfit is stacked from the floor up: shoes, then bottoms (with the bag beside them), then
// the upper body. A group is lifted only as far as it needs to clear the one below by `gap`.
export type StackGroup = "feet" | "legs" | "torso";
export const STACK_GROUP: Readonly<Record<ModelSlot, StackGroup>> = {
  shoes: "feet",
  bottom: "legs",
  bag: "legs",
  top: "torso",
  dress: "torso",
  outer: "torso",
};
const STACK_ORDER: readonly StackGroup[] = ["feet", "legs", "torso"];

export interface Extent {
  readonly min: number;
  readonly max: number;
}

export interface Stack {
  readonly lifts: Readonly<Record<StackGroup, number>>;
  readonly top: number;
}

export function stackOutfit(extents: Partial<Record<StackGroup, Extent>>, gap: number): Stack {
  const lifts: Record<StackGroup, number> = { feet: 0, legs: 0, torso: 0 };
  let below: number | undefined;
  for (const group of STACK_ORDER) {
    const extent = extents[group];
    if (!extent) continue;
    lifts[group] = below === undefined ? 0 : Math.max(0, below + gap - extent.min);
    below = extent.max + lifts[group];
  }
  return { lifts, top: below ?? 0 };
}

// Per-garment size in percent, set by the visitor to settle how layers sit (ADR 0017). Only sizes
// that differ from 100 are kept. URL form: "&size=garment_a:110,garment_b:95".
export type ModelSizes = Readonly<Record<string, number>>;
export const SIZE_RANGE = { min: 80, max: 120, step: 5 } as const;

export function clampSize(value: number): number {
  if (!Number.isFinite(value)) return 100;
  const stepped = Math.round(value / SIZE_RANGE.step) * SIZE_RANGE.step;
  return Math.min(SIZE_RANGE.max, Math.max(SIZE_RANGE.min, stepped));
}

export function setSize(sizes: ModelSizes, garmentId: string, value: number): ModelSizes {
  const next = { ...sizes };
  const size = clampSize(value);
  if (size === 100) delete next[garmentId];
  else next[garmentId] = size;
  return next;
}

export function encodeSizes(sizes: ModelSizes, look: ModelLook): string {
  return lookGarments(look)
    .filter((garment) => sizes[garment.id] !== undefined && sizes[garment.id] !== 100)
    .map((garment) => `${garment.id}:${sizes[garment.id]}`)
    .join(",");
}

export function decodeSizes(value: string | null | undefined): ModelSizes {
  let sizes: ModelSizes = {};
  for (const part of (value ?? "").split(",").slice(0, MODEL_SLOTS.length)) {
    const [id, raw] = part.split(":");
    if (id && BY_ID.has(id.trim()) && raw !== undefined) sizes = setSize(sizes, id.trim(), Number(raw));
  }
  return sizes;
}

// One garment in Compose's 360° view (ADR 0025). A demo garment shows its prepared model; any
// other garment with a cutout is built in the browser as a photo relief.
export interface StagePiece {
  readonly key: string;
  readonly slot: ModelSlot;
  readonly model:
    | { readonly kind: "glb"; readonly url: string }
    | { readonly kind: "relief"; readonly source: ReliefSource };
}

export const SLOT_OF_CATEGORY: Readonly<Record<GarmentCategory, ModelSlot>> = {
  outerwear: "outer",
  tops: "top",
  dresses: "dress",
  bottoms: "bottom",
  footwear: "shoes",
  bags: "bag",
  // Shown beside the legs like a bag on the 3D stage until accessories have a place of their own.
  accessories: "bag",
};

type PieceGarment = Pick<Garment, "id" | "category" | "imageUrl" | "backImageUrl" | "depthImageUrl" | "backDepthImageUrl">;

// Garments without an image yet (the placeholder) are left out; Compose keeps one per category.
export function stagePiecesOf(garments: readonly PieceGarment[], placeholder: string): StagePiece[] {
  return garments.flatMap((garment): StagePiece[] => {
    const slot = SLOT_OF_CATEGORY[garment.category];
    const demo = BY_ID.get(garment.id);
    if (demo && !demo.height) return [{ key: garment.id, slot, model: { kind: "glb", url: garmentModelUrl(demo) } }];
    if (demo) {
      return [{
        key: garment.id,
        slot,
        model: {
          kind: "relief",
          source: {
            key: garment.id,
            category: garment.category,
            height: demo.height,
            front: `/mock/garments/cutouts/${demo.file}.png`,
            back: `/mock/garments/backs/${demo.file}.png`,
            frontDepth: `/mock/garments/depth/${demo.file}.png`,
            backDepth: `/mock/garments/depth/${demo.file}-back.png`,
          },
        },
      }];
    }
    if (garment.imageUrl === placeholder) return [];
    return [{
      key: garment.id,
      slot,
      model: {
        kind: "relief",
        source: {
          key: garment.id,
          category: garment.category,
          front: garment.imageUrl,
          back: garment.backImageUrl,
          frontDepth: garment.depthImageUrl,
          backDepth: garment.backDepthImageUrl,
        },
      },
    }];
  });
}

// The demo picture of a saved look (Model, ADR 0027), or null when it wears nothing that can be dressed.
export function demoTryOnUrl(garmentIds: readonly string[]): string | null {
  const look = decodeLook(garmentIds.join(","));
  return TRY_ON_SLOTS.some((slot) => look[slot]) ? tryOnImageUrl(look) : null;
}

export const DEFAULT_LOOK: ModelLook = decodeLook(
  "garment_slate_blazer,garment_white_poplin_shirt,garment_ink_denim,garment_mesh_trainers",
);
