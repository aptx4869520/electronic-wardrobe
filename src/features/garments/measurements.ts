import type { GarmentCategory } from "@/features/garments/types";

// A piece's flat sizes in cm, as shops list them (ADR 0052), kept in garments.measurements. Each kind
// of piece has its own sizes; two of them (a width for across, a length for down) let the try-on lay
// the piece on the mannequin by code. Members may save some and add the rest later.

export const MEASUREMENT_KEYS = ["shoulder", "length", "sleeve", "chest", "waist", "total", "rise", "inseam", "hem", "thigh"] as const;
export type MeasurementKey = (typeof MEASUREMENT_KEYS)[number];
export type GarmentMeasurements = Partial<Record<MeasurementKey, number>>;

// What each size is called and how to measure it (shown in a card beside its field), and the widest
// range accepted (cm). Measured with the piece laid flat, as shops list them.
export const MEASUREMENT_FIELDS: Record<MeasurementKey, { readonly label: string; readonly description: string; readonly min: number; readonly max: number }> = {
  shoulder: { label: "Shoulder", description: "Straight across the back, from one shoulder seam to the other.", min: 20, max: 90 },
  length: { label: "Length", description: "From the back of the neck, where the collar meets the body, down to the hem.", min: 20, max: 200 },
  sleeve: { label: "Sleeve", description: "From the shoulder seam down the outside of the sleeve to the end of the cuff.", min: 5, max: 110 },
  chest: { label: "Chest", description: "Across the front from armpit to armpit, laid flat: half the chest all round.", min: 20, max: 110 },
  waist: { label: "Waist", description: "All the way round the waistband. Laid flat, it is twice the width.", min: 40, max: 200 },
  total: { label: "Total length", description: "From the top of the waistband down to the hem.", min: 20, max: 160 },
  rise: { label: "Rise", description: "From the crotch seam up to the top of the waistband, at the front.", min: 10, max: 70 },
  inseam: { label: "Inseam", description: "From the crotch seam down the inside of the leg to the hem.", min: 5, max: 130 },
  hem: { label: "Hem", description: "Straight across the hem laid flat: one leg opening, or a skirt's whole hem.", min: 5, max: 70 },
  thigh: { label: "Thigh", description: "Across one leg just below the crotch, laid flat.", min: 10, max: 70 },
};

// How a piece is laid on the mannequin, from its category and kind; null for one laid on by the
// image models (ADR 0026): dresses, skirts, shorts, shoes, bags, accessories, and bottoms of no kind.
export type LayeringKind = "top" | "sleeveless" | "trousers" | "skirt";

// A skirt's kind is its length (ADR 0089); every length is laid on the same way.
const SKIRT_KINDS: ReadonlySet<string> = new Set(["mini-skirt", "midi-skirt", "maxi-skirt"]);

export function layeringKindOf(category: GarmentCategory, subcategory: string | null | undefined): LayeringKind | null {
  if (category === "tops" || category === "outerwear") return subcategory === "sleeveless" ? "sleeveless" : "top";
  if (category === "bottoms" && subcategory === "trousers") return "trousers";
  if (category === "bottoms" && SKIRT_KINDS.has(subcategory ?? "")) return "skirt";
  return null;
}

// Which sizes a piece keeps: the layering kinds, and dresses and shorts (owner, 2026-11-19), whose
// sizes are kept and shown but which the image models still lay on (layeringKindOf stays null).
export type SizeKind = LayeringKind | "dress" | "sleeveless-dress" | "shorts";

export function sizeKindOf(category: GarmentCategory, subcategory: string | null | undefined): SizeKind | null {
  if (category === "dresses") return subcategory === "sleeveless" ? "sleeveless-dress" : "dress";
  if (category === "bottoms" && subcategory === "shorts") return "shorts";
  return layeringKindOf(category, subcategory);
}

// How a piece is drawn beyond its size kind: outerwear as a blazer or a jacket (else a coat); a top or a
// dress with short or long sleeves (a top with none is long-sleeved, a dress short-sleeved); a skirt's
// length (none is midi).
const DRAWING_CUTS = ["blazer", "jacket", "short-sleeve", "long-sleeve", "mini-skirt", "midi-skirt", "maxi-skirt"] as const;
export type DrawingCut = (typeof DRAWING_CUTS)[number];
export const drawingCutOf = (subcategory: string | null | undefined): DrawingCut | null =>
  (DRAWING_CUTS as readonly string[]).includes(subcategory ?? "") ? (subcategory as DrawingCut) : null;

// The sizes asked for each kind, required ones first.
export const SIZES_OF: Record<SizeKind, { readonly required: readonly MeasurementKey[]; readonly optional: readonly MeasurementKey[] }> = {
  top: { required: ["shoulder", "length"], optional: ["sleeve", "chest"] },
  sleeveless: { required: ["shoulder", "length"], optional: ["chest"] },
  trousers: { required: ["waist", "total"], optional: ["rise", "inseam", "hem", "thigh"] },
  skirt: { required: ["waist", "total"], optional: ["hem"] },
  dress: { required: ["shoulder", "length"], optional: ["chest", "sleeve"] },
  "sleeveless-dress": { required: ["shoulder", "length"], optional: ["chest"] },
  shorts: { required: ["waist", "total"], optional: ["rise", "inseam", "hem", "thigh"] },
};

// Shared display abbreviations: L is garment length or trousers' total length, by kind.
export const MEASUREMENT_ABBREVIATIONS: Record<MeasurementKey, string> = {
  shoulder: "Sh", length: "L", sleeve: "Sl", chest: "C", waist: "W",
  total: "L", rise: "R", inseam: "I", hem: "H", thigh: "T",
};

// Summary order follows the body from upper areas to the hem, with overall length last.
// Keep required/optional editing and validation order independent of this display order.
export const MEASUREMENT_DISPLAY_ORDER: Record<SizeKind, readonly MeasurementKey[]> = {
  top: ["chest", "shoulder", "sleeve", "length"],
  sleeveless: ["chest", "shoulder", "length"],
  trousers: ["waist", "rise", "thigh", "inseam", "hem", "total"],
  skirt: ["waist", "hem", "total"],
  dress: ["chest", "shoulder", "sleeve", "length"],
  "sleeveless-dress": ["chest", "shoulder", "length"],
  shorts: ["waist", "rise", "thigh", "inseam", "hem", "total"],
};

export function sizesSummary(kind: SizeKind, measurements: GarmentMeasurements | undefined, format: "compact" | "full" = "compact"): string {
  const given = MEASUREMENT_DISPLAY_ORDER[kind].filter((key) => measurements?.[key] != null);
  if (format === "full") return given.map((key) => `${MEASUREMENT_FIELDS[key].label} ${measurements![key]}`).join(" · ") + (given.length ? " cm" : "");
  return given.map((key) => `${MEASUREMENT_ABBREVIATIONS[key]} ${measurements![key]}`).join(" ");
}

// The sizes a member typed, checked: only this kind's keys, each a number in range with at most one
// decimal. Empty values are dropped; nothing left is null. Returns an error message for anything else.
export function parseMeasurements(kind: SizeKind, input: unknown): { readonly measurements: GarmentMeasurements | null } | { readonly error: string } {
  if (input === null || input === undefined) return { measurements: null };
  if (typeof input !== "object" || Array.isArray(input)) return { error: "Sizes could not be read" };
  const allowed = new Set<string>([...SIZES_OF[kind].required, ...SIZES_OF[kind].optional]);
  const out: GarmentMeasurements = {};
  for (const [key, raw] of Object.entries(input)) {
    if (raw === null || raw === undefined || raw === "") continue;
    if (!allowed.has(key)) return { error: "That size does not belong to this kind of piece" };
    const value = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw.trim()) : Number.NaN;
    const field = MEASUREMENT_FIELDS[key as MeasurementKey];
    if (!Number.isFinite(value) || value < field.min || value > field.max) {
      return { error: `${field.label} must be between ${field.min} and ${field.max} cm` };
    }
    // Times ten, 56.3 is 563.0000000000001: compare within a hair.
    if (Math.abs(Math.round(value * 10) - value * 10) > 1e-6) return { error: `${field.label}: at most one decimal` };
    out[key as MeasurementKey] = value;
  }
  return { measurements: Object.keys(out).length ? out : null };
}

// Whether the sizes are enough to lay the piece on by code: the required two, where trousers may give
// rise + inseam instead of the total length.
export function hasRequiredSizes(kind: SizeKind, m: GarmentMeasurements | null | undefined): boolean {
  if (!m) return false;
  if (kind === "trousers" || kind === "shorts") return !!m.waist && (!!m.total || (!!m.rise && !!m.inseam));
  return SIZES_OF[kind].required.every((key) => !!m[key]);
}
