export const PHOTO_INPUT_MAX_BYTES = 2 * 1024 * 1024;
export const PHOTO_MAX_PRODUCTS = 8;
export type PhotoTryOnResult =
  | { readonly status: "processing"; readonly id: string; readonly step: number; readonly steps: number }
  | { readonly status: "ready"; readonly id: string; readonly imageUrl: string }
  | { readonly status: "failed"; readonly id: string }
  // `balance`: the member's points, null when not charged; each piece costs `pieceCost` points (ADR 0082).
  | { readonly status: "not-started"; readonly remaining: number | null; readonly limit: number | null; readonly balance?: number | null; readonly pieceCost?: number; readonly hdPieceCost?: number | null; readonly portraitCost?: number; readonly hdPortraitCost?: number | null }
  | { readonly status: "points-short"; readonly cost: number; readonly balance: number }
  | { readonly status: "quota-exceeded" | "site-closed" | "sign-in-required" | "unavailable" }
  | { readonly status: "invalid-input"; readonly message: string };
// A finished photo try-on kept on the Photos page; it can be the starting picture of the next one.
export interface SavedPhoto {
  readonly id: string; readonly imageUrl: string; readonly createdAt: string;
  // The pieces it wore (ADR 0072): null when not recorded (older pictures), [] for an uploaded product.
  readonly garmentIds: readonly string[] | null;
  // A mannequin look's side (Photos → Mannequin looks); absent for a photo try-on.
  readonly side?: "front" | "back";
  readonly category?: import("@/features/photo-tools/options").PhotoCategory;
}
export const SAVED_PHOTOS_LIMIT = 120;
