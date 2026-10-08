import type { OutfitRepository } from "@/features/outfits/repositories/outfit-repository";
import type {
  CreateOutfitInput,
  Outfit,
  UpdateOutfitInput,
} from "@/features/outfits/types";
import { RepositoryEntityNotFoundError } from "@/lib/errors/repository-error";
import { mockOutfits } from "@/mocks/outfits";

type Clock = () => string;

const cloneOutfit = (outfit: Outfit): Outfit => ({
  ...outfit,
  garmentIds: [...outfit.garmentIds],
});
const newestFirst = (a: Outfit, b: Outfit) =>
  b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);

export class MockOutfitRepository implements OutfitRepository {
  private readonly records = new Map<string, Outfit>();
  private sequence: number;

  constructor(
    seed: readonly Outfit[] = mockOutfits,
    private readonly now: Clock = () => new Date().toISOString(),
  ) {
    seed.forEach((outfit) => this.records.set(outfit.id, cloneOutfit(outfit)));
    this.sequence = seed.length;
  }

  async getAll(): Promise<Outfit[]> {
    return [...this.records.values()].sort(newestFirst).map(cloneOutfit);
  }

  async getById(id: string): Promise<Outfit | null> {
    const outfit = this.records.get(id);
    return outfit ? cloneOutfit(outfit) : null;
  }

  async getByOwnerId(ownerId: string): Promise<Outfit[]> {
    return [...this.records.values()]
      .filter((outfit) => outfit.ownerId === ownerId)
      .sort(newestFirst)
      .map(cloneOutfit);
  }

  async create(input: CreateOutfitInput): Promise<Outfit> {
    const timestamp = this.now();
    this.sequence += 1;
    const outfit: Outfit = {
      ...input,
      garmentIds: [...input.garmentIds],
      id: `outfit_mock_${String(this.sequence).padStart(3, "0")}`,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    this.records.set(outfit.id, outfit);
    return cloneOutfit(outfit);
  }

  async update(id: string, input: UpdateOutfitInput): Promise<Outfit> {
    const current = this.records.get(id);
    if (!current) {
      throw new RepositoryEntityNotFoundError("Outfit", id);
    }

    const outfit: Outfit = {
      ...current,
      ...input,
      garmentIds: input.garmentIds ? [...input.garmentIds] : current.garmentIds,
      id,
      updatedAt: this.now(),
    };

    this.records.set(id, outfit);
    return cloneOutfit(outfit);
  }

  async remove(id: string): Promise<void> {
    if (!this.records.delete(id)) {
      throw new RepositoryEntityNotFoundError("Outfit", id);
    }
  }
}
