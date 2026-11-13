import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SavedPhotos } from "@/features/try-on/components/saved-photos";
import { listSavedPhotos } from "@/features/try-on/actions/photo-try-on";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";

export const metadata: Metadata = {
  title: "Photos — Electronic Wardrobe",
  description: "Your full-length photo try-ons, kept privately to wear again.",
};

// Every finished photo try-on is kept here (ADR 0070). Members only; visitors sign in first.
async function CurrentPhotos() {
  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;
  if (wardrobe.kind === "demo") redirect(`/login?next=${encodeURIComponent("/photos")}&reason=session`);
  const photos = await listSavedPhotos();
  if (photos === null) return <WardrobeUnavailable reason="unavailable" />;
  return <SavedPhotos photos={photos} />;
}

export default function PhotosRoute() {
  return (
    <Suspense fallback={null}>
      <CurrentPhotos />
    </Suspense>
  );
}
