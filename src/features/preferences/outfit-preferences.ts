import { GARMENT_STYLES } from "@/features/garments/constants";
import type { Sensitivity } from "@/features/weather/outfit-basis";

// How the member likes to be dressed (owner, 2026-11-23), for the weather outfit and its AI pick.
// Null means "not answered", which reads as the default.

export const COMMUTES = ["scooter", "transit", "walk", "car"] as const;
export const LAYERINGS = ["layers", "single"] as const;
export const ROTATIONS = ["favourites", "rotate"] as const;
export const SENSITIVITIES = ["cold", "normal", "warm"] as const satisfies readonly Sensitivity[];
export const MAX_NOTES = 500;

export type Commute = (typeof COMMUTES)[number];
export type Layering = (typeof LAYERINGS)[number];
export type Rotation = (typeof ROTATIONS)[number];
export type StyleTag = (typeof GARMENT_STYLES)[number];

export interface OutfitPreferences {
  readonly sensitivity: Sensitivity | null;
  readonly commute: Commute | null;
  readonly layering: Layering | null;
  readonly styles: readonly StyleTag[];
  readonly rotation: Rotation | null;
  // The member's own words to the AI, like a short memory.
  readonly notes: string | null;
}

export const NO_PREFERENCES: OutfitPreferences = { sensitivity: null, commute: null, layering: null, styles: [], rotation: null, notes: null };

const oneOf = <T extends string>(list: readonly T[], value: unknown): T | null =>
  typeof value === "string" && (list as readonly string[]).includes(value) ? (value as T) : null;

// Tidies what came from the page: unknown choices become "not answered", styles keep only known tags
// (no repeats), notes are trimmed and at most 500 characters. Throws nothing: a bad field is dropped.
export function cleanOutfitPreferences(input: unknown): OutfitPreferences {
  const raw = (input ?? {}) as Record<string, unknown>;
  const styles = Array.isArray(raw.styles)
    ? [...new Set(raw.styles.filter((style): style is StyleTag => oneOf(GARMENT_STYLES, style) !== null))]
    : [];
  const notes = typeof raw.notes === "string" ? raw.notes.trim().slice(0, MAX_NOTES) : "";
  return {
    sensitivity: oneOf(SENSITIVITIES, raw.sensitivity),
    commute: oneOf(COMMUTES, raw.commute),
    layering: oneOf(LAYERINGS, raw.layering),
    styles,
    rotation: oneOf(ROTATIONS, raw.rotation),
    notes: notes || null,
  };
}
