import type { Garment } from "@/features/garments/types";
import {
  CURRENT_MEMBER_OUTFIT_MAX_GARMENTS,
  CURRENT_MEMBER_OUTFIT_NAME_MAX_LENGTH,
} from "@/features/outfits/repositories/current-member-outfit-repository";

export const OUTFIT_NAME_MAX_LENGTH = CURRENT_MEMBER_OUTFIT_NAME_MAX_LENGTH;

export class OutfitValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OutfitValidationError";
  }
}

export interface LookDraft {
  readonly name: string;
  readonly garmentIds: readonly string[];
}

function hasCategoryConflict(garments: readonly Pick<Garment, "category">[]) {
  const categories = new Set(garments.map((garment) => garment.category));
  if (categories.size !== garments.length) return true;
  return categories.has("dresses")
    && (categories.has("tops") || categories.has("bottoms"));
}

// Product rules for a look, shared by the Compose screen and the save action on the server.
// `accessibleGarments` must contain only garments the current member may use.
export function validateLookDraft(
  draft: LookDraft,
  accessibleGarments: readonly Pick<Garment, "id" | "category">[],
): { readonly name: string; readonly garmentIds: readonly string[] } {
  const name = draft.name.trim();
  if (!name) throw new OutfitValidationError("Enter a name for this look.");
  if (Array.from(name).length > OUTFIT_NAME_MAX_LENGTH) {
    throw new OutfitValidationError(
      `Keep the look name within ${OUTFIT_NAME_MAX_LENGTH} characters.`,
    );
  }
  if (draft.garmentIds.length === 0) {
    throw new OutfitValidationError("Add at least one piece before saving.");
  }
  if (draft.garmentIds.length > CURRENT_MEMBER_OUTFIT_MAX_GARMENTS) {
    throw new OutfitValidationError(
      `A look can hold up to ${CURRENT_MEMBER_OUTFIT_MAX_GARMENTS} pieces.`,
    );
  }
  if (new Set(draft.garmentIds).size !== draft.garmentIds.length) {
    throw new OutfitValidationError("A look cannot contain the same piece twice.");
  }

  const garmentById = new Map(accessibleGarments.map((garment) => [garment.id, garment]));
  const selected = draft.garmentIds.map((id) => garmentById.get(id));
  if (selected.some((garment) => !garment)) {
    throw new OutfitValidationError("This look includes an unavailable piece.");
  }
  if (hasCategoryConflict(selected as Pick<Garment, "category">[])) {
    throw new OutfitValidationError("This look includes conflicting garment categories.");
  }

  return { name, garmentIds: [...draft.garmentIds] };
}
