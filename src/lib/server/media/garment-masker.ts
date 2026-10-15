import type { GarmentCategory } from "@/features/garments/types";

// Finds the garment itself, excluding hangers, clips, and hooks, so they can be cut away from a
// background-removed photo (ADR 0011 addendum). Server only.
export interface GarmentMasker {
  readonly version: string;
  // `source` follows BackgroundRemover: a signed URL or a data URI under 1 MB. Resolves to an
  // image the same size as the source: white where the garment is, black elsewhere.
  maskGarment(source: string, category: GarmentCategory): Promise<Uint8Array>;
  // Starts the model without waiting, so a cold model is booting while the member fills in the
  // form. Best effort; never throws.
  warmUp(): Promise<void>;
}
