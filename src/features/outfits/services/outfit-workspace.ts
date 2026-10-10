import type { GarmentRepository } from "@/features/garments/repositories/garment-repository";
import type { Garment } from "@/features/garments/types";
import type { OutfitRepository } from "@/features/outfits/repositories/outfit-repository";
import type { Outfit } from "@/features/outfits/types";

interface OutfitWorkspaceRepositories {
  readonly garments: Pick<GarmentRepository, "getByOwnerId">;
  readonly outfits: Pick<OutfitRepository, "getByOwnerId">;
}

export interface OutfitWorkspace {
  readonly ownerId: string;
  readonly garments: readonly Garment[];
  readonly savedLooks: readonly Outfit[];
}

export async function loadOutfitWorkspace(
  ownerId: string,
  repositories: OutfitWorkspaceRepositories,
): Promise<OutfitWorkspace> {
  const [garments, outfits] = await Promise.all([
    repositories.garments.getByOwnerId(ownerId),
    repositories.outfits.getByOwnerId(ownerId),
  ]);
  const garmentById = new Map(garments.map((garment) => [garment.id, garment]));

  return {
    ownerId,
    garments,
    savedLooks: outfits.map((outfit) => ({
      ...outfit,
      garmentIds: outfit.garmentIds.filter((garmentId) => garmentById.has(garmentId)),
    })),
  };
}
