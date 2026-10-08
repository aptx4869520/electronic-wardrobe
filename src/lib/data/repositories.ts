import type { GarmentRepository } from "@/features/garments/repositories/garment-repository";
import { MockGarmentRepository } from "@/features/garments/repositories/mock-garment-repository";
import type { OutfitRepository } from "@/features/outfits/repositories/outfit-repository";
import { MockOutfitRepository } from "@/features/outfits/repositories/mock-outfit-repository";
import { MockUserRepository } from "@/features/profile/repositories/mock-user-repository";
import type { UserRepository } from "@/features/profile/repositories/user-repository";
import { mockGarments } from "@/mocks/garments";
import { mockOutfits } from "@/mocks/outfits";
import { mockUsers } from "@/mocks/users";
import { validateMockData } from "@/mocks/validate";

export interface Repositories {
  readonly garments: GarmentRepository;
  readonly outfits: OutfitRepository;
  readonly users: UserRepository;
}

export function createRepositories(
  dataSource = process.env.NEXT_PUBLIC_DATA_SOURCE ?? "mock",
): Repositories {
  if (dataSource !== "mock") {
    throw new Error(`Unsupported data source: ${dataSource}`);
  }

  validateMockData(mockUsers, mockGarments, mockOutfits);

  return {
    garments: new MockGarmentRepository(),
    outfits: new MockOutfitRepository(),
    users: new MockUserRepository(),
  };
}

export const repositories = createRepositories();
