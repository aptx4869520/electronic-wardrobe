import type {
  CreateOutfitInput,
  Outfit,
  UpdateOutfitInput,
} from "@/features/outfits/types";

export interface OutfitRepository {
  getAll(): Promise<Outfit[]>;
  getById(id: string): Promise<Outfit | null>;
  getByOwnerId(ownerId: string): Promise<Outfit[]>;
  create(input: CreateOutfitInput): Promise<Outfit>;
  update(id: string, input: UpdateOutfitInput): Promise<Outfit>;
  remove(id: string): Promise<void>;
}
