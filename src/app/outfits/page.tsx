import type { Metadata } from "next";
import { Suspense } from "react";
import { OutfitBuilder } from "@/features/outfits/components/outfit-builder";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";

export const metadata: Metadata = {
  title: "Compose — Electronic Wardrobe",
  description: "Compose and save outfits from your personal garment archive.",
};

interface ComposeProps {
  readonly searchParams: Promise<{ readonly look?: string | string[] }>;
}

// Reads the session cookie, so it streams in after the static shell. `?look=<id>` opens a saved
// look for editing (Model's "Edit in Compose").
async function CurrentCompose({ searchParams }: ComposeProps) {
  const params = await searchParams;
  const lookId = Array.isArray(params.look) ? params.look[0] : params.look;
  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;

  const ownerId = wardrobe.kind === "member" ? wardrobe.ownerId : "demo";
  return (
    <OutfitBuilder
      // A new look to open starts the builder afresh with that look's pieces.
      key={lookId ?? "compose"}
      initialLookId={lookId}
      mode={wardrobe.kind}
      workspace={{ ownerId, garments: wardrobe.garments, savedLooks: wardrobe.outfits }}
    />
  );
}

export default function OutfitsPage({ searchParams }: ComposeProps) {
  return (
    <Suspense fallback={null}>
      <CurrentCompose searchParams={searchParams} />
    </Suspense>
  );
}
