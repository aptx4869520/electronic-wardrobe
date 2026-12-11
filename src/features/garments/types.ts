import type { GarmentArchive } from "@/features/garments/repositories/current-member-garment-repository";
import type { GARMENT_CATEGORIES, GARMENT_SEASONS, GARMENT_STYLES } from "@/features/garments/constants";
import type { GarmentMeasurements } from "@/features/garments/measurements";

export type GarmentCategory = (typeof GARMENT_CATEGORIES)[number];
export type GarmentSeason = (typeof GARMENT_SEASONS)[number];
// A known style's key, or the member's own word (ADR 0048 addendum).
export type KnownGarmentStyle = (typeof GARMENT_STYLES)[number];
export type GarmentStyle = KnownGarmentStyle | (string & {});

export interface Garment {
  readonly id: string;
  readonly ownerId: string;
  readonly name: string;
  readonly brand?: string;
  readonly category: GarmentCategory;
  // The kind of bag or accessory (ADR 0047), of bottoms, or a sleeveless top (ADR 0052).
  readonly subcategory?: string;
  readonly color?: string;
  readonly material?: string;
  // The size on its tag (ADR 0091), e.g. "M" or "EU 38".
  readonly size?: string;
  readonly season?: GarmentSeason;
  // The collection it was shown in (ADR 0113), "2026-SS", and the maker's style number.
  readonly collection?: string;
  readonly styleNumber?: string;
  readonly notes?: string;
  // What it cost, in New Taiwan dollars, and up to three style tags (ADR 0048).
  readonly purchasePrice?: number;
  // When it was bought (ADR 0099), YYYY-MM-DD.
  readonly purchasedOn?: string;
  readonly styles?: readonly GarmentStyle[];
  // Flat sizes in cm (ADR 0052).
  readonly measurements?: GarmentMeasurements;
  readonly imageUrl: string;
  // Back image; demo garments derive it from `imageUrl` (see garment-images.ts).
  readonly backImageUrl?: string;
  // Depth maps made at upload for the 3D relief (ADR 0025); absent for older or demo garments.
  readonly depthImageUrl?: string;
  readonly backDepthImageUrl?: string;
  // Members' own garments only: kept out of what friends see (ADR 0030).
  readonly hiddenFromFriends?: boolean;
  // Added with a new account (ADR 0044), labelled "Sample" in the closet.
  readonly isSample?: boolean;
  // In the archive (owner, 2026-11-26): why and when; absent while it is in the wardrobe.
  readonly archive?: GarmentArchive;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type CreateGarmentInput = Omit<Garment, "id" | "createdAt" | "updatedAt">;
export type UpdateGarmentInput = Partial<Omit<CreateGarmentInput, "ownerId">>;
