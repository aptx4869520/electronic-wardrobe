// Turns a garment photo into a cutout with a transparent background (ADR 0011). Server only.

export interface BackgroundRemover {
  // Recorded in assets.processor_version for images this remover produced.
  readonly version: string;
  // Packshots may reposition the product, so source-aligned masks/hook trims cannot be reused.
  readonly reframesSubject?: boolean;
  // `source` is a URL the provider can read for a few minutes (a signed read URL) or, when the
  // storage is not reachable from the internet (local development), a data URI under 1 MB.
  // Resolves to PNG bytes with an alpha channel.
  // `note` is the member's shape note (ADR 0075); only a generative remover uses it.
  removeBackground(source: string, context?: { readonly role: "front" | "back"; readonly note?: string | null }): Promise<Uint8Array>;
}

// The provider could not produce a cutout right now (throttled, out of credit, timed out, or
// failed). Callers fall back to the photo instead of failing the upload.
export class BackgroundRemovalUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "BackgroundRemovalUnavailableError";
  }
}
