import type { Metadata } from "next";
import { Suspense } from "react";
import { LookShowcase } from "@/features/model-studio/components/look-showcase";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";

export const metadata: Metadata = {
  title: "Model — Electronic Wardrobe",
  description: "Your saved looks, worn by a display mannequin.",
};

// Reads the session cookie, so it streams in after the static shell.
async function CurrentModel() {
  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;
  return <LookShowcase mode={wardrobe.kind} garments={wardrobe.garments} looks={wardrobe.outfits} />;
}

export default function ModelRoute() {
  return (
    <Suspense fallback={null}>
      <CurrentModel />
    </Suspense>
  );
}
