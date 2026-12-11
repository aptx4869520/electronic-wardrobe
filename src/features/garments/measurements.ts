import type { GarmentCategory } from "@/features/garments/types";

// A piece's flat sizes in cm, as shops list them (ADR 0052), kept in garments.measurements. Each kind
// of piece has its own sizes; two of them (a width for across, a length for down) let the try-on lay
// the piece on the mannequin by code. Members may save some and add the rest later.

export const MEASUREMENT_KEYS = ["shoulder", "length", "sleeve", "chest", "waist", "total", "rise", "inseam", "hem", "thigh"] as const;
export type MeasurementKey = (typeof MEASUREMENT_KEYS)[number];
export type GarmentMeasurements = Partial<Record<MeasurementKey, number>>;

// The widest range accepted (cm), measured with the piece laid flat, as shops list them. What each size
// is called and how to measure it are words: `closet.sizes` in src/i18n/messages/parts/closet.ts.
export const MEASUREMENT_RANGES: Record<MeasurementKey, { readonly min: number; readonly max: number }> = {
  shoulder: { min: 20, max: 90 },
  length: { min: 20, max: 200 },
  sleeve: { min: 5, max: 110 },
  chest: { min: 20, max: 110 },
  waist: { min: 40, max: 200 },
  total: { min: 20, max: 160 },
  rise: { min: 10, max: 70 },
  inseam: { min: 5, max: 130 },
  hem: { min: 5, max: 70 },
  thigh: { min: 10, max: 70 },
};

// The words these functions need, in the reader's language (`closet.sizes`).
export type MeasurementWords = {
  readonly names: Record<MeasurementKey, { readonly label: string; readonly short: string; readonly description: string }>;
  readonly inCmAll: (sizes: string) => string;
  readonly unreadable: string;
  readonly wrongKind: string;
  readonly outOfRange: (label: string, min: number, max: number) => string;
  readonly oneDecimal: (label: string) => string;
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

export function sizesSummary(kind: SizeKind, measurements: GarmentMeasurements | undefined, words: MeasurementWords, format: "compact" | "full" = "compact"): string {
  const given = MEASUREMENT_DISPLAY_ORDER[kind].filter((key) => measurements?.[key] != null);
  if (format === "full") return given.length ? words.inCmAll(given.map((key) => `${words.names[key].label} ${measurements![key]}`).join(" · ")) : "";
  return given.map((key) => `${words.names[key].short} ${measurements![key]}`).join(" ");
}

// The sizes a member typed, checked: only this kind's keys, each a number in range with at most one
// decimal. Empty values are dropped; nothing left is null. Returns an error message for anything else.
export function parseMeasurements(kind: SizeKind, input: unknown, words: MeasurementWords): { readonly measurements: GarmentMeasurements | null } | { readonly error: string } {
  if (input === null || input === undefined) return { measurements: null };
  if (typeof input !== "object" || Array.isArray(input)) return { error: words.unreadable };
  const allowed = new Set<string>([...SIZES_OF[kind].required, ...SIZES_OF[kind].optional]);
  const out: GarmentMeasurements = {};
  for (const [key, raw] of Object.entries(input)) {
    if (raw === null || raw === undefined || raw === "") continue;
    if (!allowed.has(key)) return { error: words.wrongKind };
    const value = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw.trim()) : Number.NaN;
    const { min, max } = MEASUREMENT_RANGES[key as MeasurementKey];
    const { label } = words.names[key as MeasurementKey];
    if (!Number.isFinite(value) || value < min || value > max) {
      return { error: words.outOfRange(label, min, max) };
    }
    // Times ten, 56.3 is 563.0000000000001: compare within a hair.
    if (Math.abs(Math.round(value * 10) - value * 10) > 1e-6) return { error: words.oneDecimal(label) };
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
