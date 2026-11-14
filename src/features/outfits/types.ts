export interface Outfit {
  readonly id: string;
  readonly ownerId: string;
  readonly name: string;
  readonly garmentIds: readonly string[];
  // The try-on picture shown to friends for this look (ADR 0078); absent for the default mannequin's.
  readonly friendPictureId?: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type CreateOutfitInput = Omit<Outfit, "id" | "createdAt" | "updatedAt">;
export type UpdateOutfitInput = Partial<Omit<CreateOutfitInput, "ownerId">>;
