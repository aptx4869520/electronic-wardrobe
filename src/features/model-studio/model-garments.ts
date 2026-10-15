import { mockGarments } from "@/mocks/garments";

// The Model studio shows 3D garments generated from the demo wardrobe's photos (TRELLIS on
// Replicate) on an invisible body: each garment is only scaled and placed for the female or male
// proportions, never reshaped (ADR 0015). A top or dress worn under outerwear uses a copy trimmed
// to what shows through it. The pipeline and its scripts live outside the repository in
// ~/Git/electronic-wardrobe-assets; this module only describes the exported files in public/models.

export type ModelBody = "female" | "male";
export type ModelSlot = "outer" | "top" | "dress" | "bottom" | "shoes" | "bag";

export const MODEL_BODIES: readonly { readonly body: ModelBody; readonly label: string }[] = [
  { body: "female", label: "Female" },
  { body: "male", label: "Male" },
];

export const MODEL_SLOTS: readonly { readonly slot: ModelSlot; readonly label: string }[] = [
  { slot: "outer", label: "Outer" },
  { slot: "top", label: "Tops" },
  { slot: "dress", label: "Dresses" },
  { slot: "bottom", label: "Bottoms" },
  { slot: "shoes", label: "Shoes" },
  { slot: "bag", label: "Bags" },
];

const MODEL_FILES: Readonly<Record<string, { slot: ModelSlot; file: string }>> = {
  garment_black_wool_coat: { slot: "outer", file: "black-wool-coat" },
  garment_slate_blazer: { slot: "outer", file: "slate-blazer" },
  garment_white_poplin_shirt: { slot: "top", file: "white-poplin-shirt" },
  garment_acid_knit: { slot: "top", file: "acid-rib-knit" },
  garment_column_dress: { slot: "dress", file: "column-dress" },
  garment_graphite_trousers: { slot: "bottom", file: "graphite-trousers" },
  garment_ink_denim: { slot: "bottom", file: "ink-denim" },
  garment_square_boots: { slot: "shoes", file: "square-toe-boots" },
  garment_mesh_trainers: { slot: "shoes", file: "mesh-trainers" },
  garment_structural_tote: { slot: "bag", file: "structural-tote" },
};

export interface ModelGarment {
  readonly id: string;
  readonly slot: ModelSlot;
  readonly file: string;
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
        name: garment.name,
        brand: garment.brand,
        season: garment.season,
        imageUrl: garment.imageUrl,
      }]
    : [];
});

const BY_ID = new Map(MODEL_GARMENTS.map((garment) => [garment.id, garment]));

export const mannequinUrl = (body: ModelBody) => `/models/mannequin/${body}.glb`;

// Layers that can sit under outerwear have a trimmed copy per outer garment.
const NESTED_SLOTS: ReadonlySet<ModelSlot> = new Set(["top", "dress"]);

export function garmentModelUrl(body: ModelBody, garment: ModelGarment, look: ModelLook = {}): string {
  const outer = look.outer ? BY_ID.get(look.outer) : undefined;
  const folder = outer && NESTED_SLOTS.has(garment.slot) ? `${body}/under-${outer.file}` : body;
  return `/models/garments/${folder}/${garment.file}.glb`;
}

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

// URL form: "?body=female&look=garment_a,garment_b". Unknown IDs and slot conflicts are dropped.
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

export function decodeBody(value: string | null | undefined): ModelBody {
  return value === "male" ? "male" : "female";
}

export const DEFAULT_LOOK: ModelLook = decodeLook(
  "garment_slate_blazer,garment_white_poplin_shirt,garment_ink_denim,garment_mesh_trainers",
);
