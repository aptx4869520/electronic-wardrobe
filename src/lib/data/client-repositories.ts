import { LocalStorageOutfitRepository } from "@/features/outfits/repositories/local-storage-outfit-repository";
import type { OutfitRepository } from "@/features/outfits/repositories/outfit-repository";
import type { Outfit } from "@/features/outfits/types";

export function createClientOutfitRepository(
  seed: readonly Outfit[],
): OutfitRepository {
  return new LocalStorageOutfitRepository(window.localStorage, seed);
}
