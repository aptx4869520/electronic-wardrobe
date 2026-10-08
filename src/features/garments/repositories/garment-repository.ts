import type {
  CreateGarmentInput,
  Garment,
  UpdateGarmentInput,
} from "@/features/garments/types";

export interface GarmentRepository {
  getAll(): Promise<Garment[]>;
  getById(id: string): Promise<Garment | null>;
  getByOwnerId(ownerId: string): Promise<Garment[]>;
  create(input: CreateGarmentInput): Promise<Garment>;
  update(id: string, input: UpdateGarmentInput): Promise<Garment>;
  remove(id: string): Promise<void>;
}
