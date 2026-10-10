import type { Metadata } from "next";
import { OutfitBuilder } from "@/features/outfits/components/outfit-builder";
import { loadOutfitWorkspace } from "@/features/outfits/services/outfit-workspace";
import { repositories } from "@/lib/data/repositories";

export const metadata: Metadata = {
  title: "Compose — Electronic Wardrobe",
  description: "Compose and save outfits from your personal garment archive.",
};

export default async function OutfitsPage() {
  const workspace = await loadOutfitWorkspace("user_cielo", repositories);
  return <OutfitBuilder workspace={workspace} />;
}
