import type { Garment } from "@/features/garments/types";
import type { Outfit } from "@/features/outfits/types";

// What the Compose screen works with: the garments it may use and the looks already saved.
export interface OutfitWorkspace {
  readonly ownerId: string;
  readonly garments: readonly Garment[];
  readonly savedLooks: readonly Outfit[];
}
