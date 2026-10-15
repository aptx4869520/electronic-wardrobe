// Turns a garment photo into a cutout with a transparent background (ADR 0011). Server only.

export interface BackgroundRemover {
  // Recorded in assets.processor_version for images this remover produced.
  readonly version: string;
  // `sourceUrl` must be readable by the provider for a few minutes (a signed read URL).
  // Resolves to PNG bytes with an alpha channel.
  removeBackground(sourceUrl: string): Promise<Uint8Array>;
}

// The provider could not produce a cutout right now (throttled, out of credit, timed out, or
// failed). Callers fall back to the photo instead of failing the upload.
export class BackgroundRemovalUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "BackgroundRemovalUnavailableError";
  }
}
