export const PHOTO_INPUT_MAX_BYTES = 2 * 1024 * 1024;
export const PHOTO_MAX_PRODUCTS = 8;
export type PhotoTryOnResult =
  | { readonly status: "processing"; readonly id: string; readonly step: number; readonly steps: number }
  | { readonly status: "ready"; readonly id: string; readonly imageUrl: string }
  | { readonly status: "failed"; readonly id: string }
  | { readonly status: "not-started"; readonly remaining: number | null; readonly limit: number | null }
  | { readonly status: "quota-exceeded" | "site-closed" | "sign-in-required" | "unavailable" }
  | { readonly status: "invalid-input"; readonly message: string };
