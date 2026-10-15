import type { Metadata } from "next";
import { Suspense } from "react";
import { OutfitBuilder } from "@/features/outfits/components/outfit-builder";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";

export const metadata: Metadata = {
  title: "Compose — Electronic Wardrobe",
  description: "Compose and save outfits from your personal garment archive.",
};

// Reads the session cookie, so it streams in after the static shell.
async function CurrentCompose() {
  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;

  const ownerId = wardrobe.kind === "member" ? wardrobe.ownerId : "demo";
  return (
    <OutfitBuilder
      mode={wardrobe.kind}
      workspace={{ ownerId, garments: wardrobe.garments, savedLooks: wardrobe.outfits }}
    />
  );
}

export default function OutfitsPage() {
  return (
    <Suspense fallback={null}>
      <CurrentCompose />
    </Suspense>
  );
}
