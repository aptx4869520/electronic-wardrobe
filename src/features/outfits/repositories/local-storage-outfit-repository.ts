import type { OutfitRepository } from "@/features/outfits/repositories/outfit-repository";
import type {
  CreateOutfitInput,
  Outfit,
  UpdateOutfitInput,
} from "@/features/outfits/types";
import { RepositoryEntityNotFoundError } from "@/lib/errors/repository-error";

const STORAGE_VERSION = 1;
export const LOCAL_OUTFIT_STORAGE_KEY = "electronic-wardrobe.outfits.v1";

interface StoredOutfits {
  readonly version: typeof STORAGE_VERSION;
  readonly outfits: readonly Outfit[];
}

type Clock = () => string;
type IdFactory = () => string;

const cloneOutfit = (outfit: Outfit): Outfit => ({
  ...outfit,
  garmentIds: [...outfit.garmentIds],
});

const newestFirst = (a: Outfit, b: Outfit) =>
  b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);

function isOutfit(value: unknown): value is Outfit {
  if (!value || typeof value !== "object") return false;
  const outfit = value as Partial<Outfit>;

  return typeof outfit.id === "string"
    && typeof outfit.ownerId === "string"
    && typeof outfit.name === "string"
    && Array.isArray(outfit.garmentIds)
    && outfit.garmentIds.every((id) => typeof id === "string")
    && typeof outfit.createdAt === "string"
    && typeof outfit.updatedAt === "string";
}

export class LocalStorageOutfitRepository implements OutfitRepository {
  constructor(
    private readonly storage: Storage,
    private readonly seed: readonly Outfit[],
    private readonly now: Clock = () => new Date().toISOString(),
    private readonly createId: IdFactory = () => `outfit_local_${crypto.randomUUID()}`,
    private readonly storageKey = LOCAL_OUTFIT_STORAGE_KEY,
  ) {}

  private readStored(): Outfit[] {
    const serialized = this.storage.getItem(this.storageKey);
    if (!serialized) return [];

    const parsed: unknown = JSON.parse(serialized);
    if (!parsed || typeof parsed !== "object") {
      throw new Error("Saved looks could not be read.");
    }

    const payload = parsed as Partial<StoredOutfits>;
    if (payload.version !== STORAGE_VERSION || !Array.isArray(payload.outfits)) {
      throw new Error("Saved looks use an unsupported data version.");
    }

    if (!payload.outfits.every(isOutfit)) {
      throw new Error("Saved looks contain invalid data.");
    }

    return payload.outfits.map(cloneOutfit);
  }

  private writeStored(outfits: readonly Outfit[]) {
    const payload: StoredOutfits = {
      version: STORAGE_VERSION,
      outfits: outfits.map(cloneOutfit),
    };
    this.storage.setItem(this.storageKey, JSON.stringify(payload));
  }

  private getMerged(): Outfit[] {
    const records = new Map(this.seed.map((outfit) => [outfit.id, cloneOutfit(outfit)]));
    this.readStored().forEach((outfit) => records.set(outfit.id, outfit));
    return [...records.values()].sort(newestFirst).map(cloneOutfit);
  }

  async getAll(): Promise<Outfit[]> {
    return this.getMerged();
  }

  async getById(id: string): Promise<Outfit | null> {
    return this.getMerged().find((outfit) => outfit.id === id) ?? null;
  }

  async getByOwnerId(ownerId: string): Promise<Outfit[]> {
    return this.getMerged().filter((outfit) => outfit.ownerId === ownerId);
  }

  async create(input: CreateOutfitInput): Promise<Outfit> {
    const timestamp = this.now();
    const outfit: Outfit = {
      ...input,
      id: this.createId(),
      garmentIds: [...input.garmentIds],
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const stored = this.readStored();
    this.writeStored([outfit, ...stored]);
    return cloneOutfit(outfit);
  }

  async update(id: string, input: UpdateOutfitInput): Promise<Outfit> {
    const stored = this.readStored();
    const index = stored.findIndex((outfit) => outfit.id === id);
    if (index < 0) throw new RepositoryEntityNotFoundError("Outfit", id);

    const current = stored[index];
    const updated: Outfit = {
      ...current,
      ...input,
      garmentIds: input.garmentIds ? [...input.garmentIds] : current.garmentIds,
      id,
      updatedAt: this.now(),
    };
    stored[index] = updated;
    this.writeStored(stored);
    return cloneOutfit(updated);
  }

  async remove(id: string): Promise<void> {
    const stored = this.readStored();
    const next = stored.filter((outfit) => outfit.id !== id);
    if (next.length === stored.length) {
      throw new RepositoryEntityNotFoundError("Outfit", id);
    }
    this.writeStored(next);
  }
}
