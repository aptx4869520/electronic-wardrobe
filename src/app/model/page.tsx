import type { Metadata } from "next";
import { Suspense } from "react";
import { LookShowcase } from "@/features/model-studio/components/look-showcase";
import { readMemberBody } from "@/features/try-on/server/member-body";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";

export const metadata: Metadata = {
  title: "Studio — Ordrobe",
  description: "Try on looks, edit photos and create videos in your studio.",
};

// Reads the session cookie, so it streams in after the static shell.
async function CurrentModel() {
  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;
  // The member's own body, saved when they last applied the sliders (ADR 0077).
  const savedBody = wardrobe.kind === "member" ? await readMemberBody({ workspaceId: wardrobe.ownerId }) : null;
  return <LookShowcase mode={wardrobe.kind} garments={wardrobe.garments} archived={wardrobe.kind === "member" ? wardrobe.archived : []} looks={wardrobe.outfits} savedBody={savedBody} />;
}

export default function ModelRoute() {
  return (
    <Suspense fallback={null}>
      <CurrentModel />
    </Suspense>
  );
}
