import type { Garment } from "@/features/garments/types";
import type { Outfit } from "@/features/outfits/types";
import type { User } from "@/features/profile/types";

export function validateMockData(
  users: readonly User[],
  garments: readonly Garment[],
  outfits: readonly Outfit[],
): void {
  const userIds = new Set(users.map((user) => user.id));
  const garmentIds = new Set(garments.map((garment) => garment.id));

  if (userIds.size !== users.length) {
    throw new Error("Mock users contain duplicate IDs.");
  }
  if (garmentIds.size !== garments.length) {
    throw new Error("Mock garments contain duplicate IDs.");
  }
  if (new Set(outfits.map((outfit) => outfit.id)).size !== outfits.length) {
    throw new Error("Mock outfits contain duplicate IDs.");
  }

  for (const garment of garments) {
    if (!userIds.has(garment.ownerId)) {
      throw new Error(`Mock garment has an unknown owner: ${garment.id}`);
    }
  }

  for (const outfit of outfits) {
    if (!userIds.has(outfit.ownerId)) {
      throw new Error(`Mock outfit has an unknown owner: ${outfit.id}`);
    }
    if (new Set(outfit.garmentIds).size !== outfit.garmentIds.length) {
      throw new Error(`Mock outfit repeats a garment: ${outfit.id}`);
    }

    for (const garmentId of outfit.garmentIds) {
      const garment = garments.find((candidate) => candidate.id === garmentId);
      if (!garment) {
        throw new Error(`Mock outfit references an unknown garment: ${outfit.id}`);
      }
      if (garment.ownerId !== outfit.ownerId) {
        throw new Error(`Mock outfit references another user's garment: ${outfit.id}`);
      }
    }
  }
}
