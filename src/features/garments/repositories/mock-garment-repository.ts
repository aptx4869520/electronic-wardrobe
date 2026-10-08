import type { GarmentRepository } from "@/features/garments/repositories/garment-repository";
import type {
  CreateGarmentInput,
  Garment,
  UpdateGarmentInput,
} from "@/features/garments/types";
import { RepositoryEntityNotFoundError } from "@/lib/errors/repository-error";
import { mockGarments } from "@/mocks/garments";

type Clock = () => string;

const cloneGarment = (garment: Garment): Garment => ({ ...garment });
const newestFirst = (a: Garment, b: Garment) =>
  b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);

export class MockGarmentRepository implements GarmentRepository {
  private readonly records = new Map<string, Garment>();
  private sequence: number;

  constructor(
    seed: readonly Garment[] = mockGarments,
    private readonly now: Clock = () => new Date().toISOString(),
  ) {
    seed.forEach((garment) => this.records.set(garment.id, cloneGarment(garment)));
    this.sequence = seed.length;
  }

  async getAll(): Promise<Garment[]> {
    return [...this.records.values()].sort(newestFirst).map(cloneGarment);
  }

  async getById(id: string): Promise<Garment | null> {
    const garment = this.records.get(id);
    return garment ? cloneGarment(garment) : null;
  }

  async getByOwnerId(ownerId: string): Promise<Garment[]> {
    return [...this.records.values()]
      .filter((garment) => garment.ownerId === ownerId)
      .sort(newestFirst)
      .map(cloneGarment);
  }

  async create(input: CreateGarmentInput): Promise<Garment> {
    const timestamp = this.now();
    this.sequence += 1;
    const garment: Garment = {
      ...input,
      id: `garment_mock_${String(this.sequence).padStart(3, "0")}`,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    this.records.set(garment.id, garment);
    return cloneGarment(garment);
  }

  async update(id: string, input: UpdateGarmentInput): Promise<Garment> {
    const current = this.records.get(id);
    if (!current) {
      throw new RepositoryEntityNotFoundError("Garment", id);
    }

    const garment: Garment = { ...current, ...input, id, updatedAt: this.now() };
    this.records.set(id, garment);
    return cloneGarment(garment);
  }

  async remove(id: string): Promise<void> {
    if (!this.records.delete(id)) {
      throw new RepositoryEntityNotFoundError("Garment", id);
    }
  }
}
