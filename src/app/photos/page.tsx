import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SavedPhotos } from "@/features/try-on/components/saved-photos";
import { listSavedPhotos } from "@/features/try-on/actions/photo-try-on";
import { listMannequinLooks } from "@/features/try-on/actions/try-on";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { POINT_COST } from "@/features/credits/pricing";
import { tryOnLimitsFor } from "@/features/try-on/server/member-limits";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";

export const metadata: Metadata = {
  title: "Photos — Ordrobe",
  description: "Your photo try-ons and mannequin looks, kept privately.",
};

// Every finished photo try-on is kept here (ADR 0070), and on a second tab every finished look on the
// mannequin (?view=looks). Members only; visitors sign in first.
async function CurrentPhotos({ searchParams }: { readonly searchParams: Promise<{ view?: string; new?: string }> }) {
  const params = await searchParams;
  const kind = params.view === "looks" ? "look" : "photo";
  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;
  if (wardrobe.kind === "demo") redirect(`/login?next=${encodeURIComponent(kind === "look" ? "/photos?view=looks" : "/photos")}&reason=session`);
  const photos = kind === "look" ? await listMannequinLooks() : await listSavedPhotos();
  if (photos === null) return <WardrobeUnavailable reason="unavailable" />;
  // Names are looked up now, so a renamed piece shows its new name and a deleted one is left out.
  const names = Object.fromEntries(wardrobe.garments.map(g => [g.id, g.name]));
  // Pro adds their own photos and changes a photo's scene (ADR 0103); the price is null when free.
  const session = await getPersonalWorkspaceSession();
  const limits = session.kind === "authenticated" ? await tryOnLimitsFor(session.context.workspaceId, session.viewer).catch(() => null) : null;
  const pro = limits?.hd ? { scenePoints: limits.charge ? POINT_COST.scene : null } : null;
  // ?new=<id>: a photo try-on that just finished opens large.
  return <SavedPhotos key={`${kind}:${params.new ?? ""}`} photos={photos} names={names} kind={kind} openId={params.new ?? null} pro={pro} />;
}

export default function PhotosRoute({ searchParams }: { readonly searchParams: Promise<{ view?: string; new?: string }> }) {
  return (
    <Suspense fallback={null}>
      <CurrentPhotos searchParams={searchParams} />
    </Suspense>
  );
}
