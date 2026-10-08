export interface Outfit {
  readonly id: string;
  readonly ownerId: string;
  readonly name: string;
  readonly garmentIds: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type CreateOutfitInput = Omit<Outfit, "id" | "createdAt" | "updatedAt">;
export type UpdateOutfitInput = Partial<Omit<CreateOutfitInput, "ownerId">>;
