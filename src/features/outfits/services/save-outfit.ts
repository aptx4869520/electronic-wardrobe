import type { Garment } from "@/features/garments/types";
import type { OutfitRepository } from "@/features/outfits/repositories/outfit-repository";
import type { Outfit } from "@/features/outfits/types";

export const OUTFIT_NAME_MAX_LENGTH = 48;

interface SaveOutfitRepositories {
  readonly outfits: Pick<OutfitRepository, "create">;
}

interface SaveOutfitInput {
  readonly ownerId: string;
  readonly name: string;
  readonly garmentIds: readonly string[];
  readonly accessibleGarments: readonly Garment[];
}

export class OutfitValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OutfitValidationError";
  }
}

function hasCategoryConflict(garments: readonly Garment[]) {
  const categories = new Set(garments.map((garment) => garment.category));
  if (categories.size !== garments.length) return true;
  return categories.has("dresses")
    && (categories.has("tops") || categories.has("bottoms"));
}

export async function saveOutfit(
  input: SaveOutfitInput,
  repositories: SaveOutfitRepositories,
): Promise<Outfit> {
  const name = input.name.trim();
  if (!name) throw new OutfitValidationError("Enter a name for this look.");
  if (name.length > OUTFIT_NAME_MAX_LENGTH) {
    throw new OutfitValidationError(
      `Keep the look name within ${OUTFIT_NAME_MAX_LENGTH} characters.`,
    );
  }
  if (input.garmentIds.length === 0) {
    throw new OutfitValidationError("Add at least one piece before saving.");
  }

  const uniqueIds = new Set(input.garmentIds);
  if (uniqueIds.size !== input.garmentIds.length) {
    throw new OutfitValidationError("A look cannot contain the same piece twice.");
  }

  const accessibleIds = new Set(
    input.accessibleGarments
      .filter((garment) => garment.ownerId === input.ownerId)
      .map((garment) => garment.id),
  );
  if (input.garmentIds.some((garmentId) => !accessibleIds.has(garmentId))) {
    throw new OutfitValidationError("This look includes an unavailable piece.");
  }

  const garmentById = new Map(
    input.accessibleGarments.map((garment) => [garment.id, garment]),
  );
  const selectedGarments = input.garmentIds
    .map((garmentId) => garmentById.get(garmentId))
    .filter((garment): garment is Garment => Boolean(garment));
  if (hasCategoryConflict(selectedGarments)) {
    throw new OutfitValidationError("This look includes conflicting garment categories.");
  }

  return repositories.outfits.create({
    ownerId: input.ownerId,
    name,
    garmentIds: [...input.garmentIds],
  });
}
