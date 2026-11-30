import { AssetLibrary } from "@/features/library-assets/asset-library";
import { listLibraryAssets } from "@/features/library-assets/actions";
import { CollectionBrowser } from "@/features/media-collections/collection-browser";
import { memberCollections, signCollectionMedia } from "@/features/media-collections/server";
import type { MediaFilter } from "@/features/media-collections/types";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { VideoLibrary } from "@/features/photo-tools/video-library";
import { listSavedVideos } from "@/features/try-on/actions/look-video";
import { SavedPhotos } from "@/features/try-on/components/saved-photos";
import { listSavedPhotos } from "@/features/try-on/actions/photo-try-on";
import { listMannequinLooks } from "@/features/try-on/actions/try-on";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { POINT_COST } from "@/features/credits/pricing";
import { tryOnLimitsFor } from "@/features/try-on/server/member-limits";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";

export const metadata: Metadata = {
  title: "Library — Ordrobe",
  description: "Your photos, videos and collections, kept privately.",
};

// Every finished photo try-on is kept here (ADR 0070), and on a second tab every finished look on the
// mannequin (?view=looks). Members only; visitors sign in first.
async function CurrentPhotos({ searchParams }: { readonly searchParams: Promise<{ view?: string; new?: string; collection?: string; media?: string }> }) {
  const params = await searchParams;
  const kind = params.view === "looks" ? "look" : "photo";
  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;
  if (wardrobe.kind === "demo") redirect(`/login?next=${encodeURIComponent(kind === "look" ? "/photos?view=looks" : "/photos")}&reason=session`);
  const names = Object.fromEntries(wardrobe.garments.map(g => [g.id, g.name]));
  const session = await getPersonalWorkspaceSession();
  const limits = session.kind === "authenticated" ? await tryOnLimitsFor(session.context.workspaceId, session.viewer).catch(() => null) : null;
  const pro = limits?.hd ? { scenePoints: limits.charge ? POINT_COST.scene : null } : null;
  if (params.view === "models" || params.view === "scenes" || params.view === "references") {
    const section=params.view;
    const assets=await listLibraryAssets(section==="models"?["model"]:section==="scenes"?["scene"]:["face","garment"]);
    if(!assets)return <WardrobeUnavailable reason="unavailable"/>;
    const modelPhotos=section==="models"?(await listSavedPhotos())?.filter(p=>p.category==="model-create")??[]:[];
    return <AssetLibrary key={section} section={section} assets={assets} models={modelPhotos} openId={params.new??null} pro={pro}/>;
  }
  if (params.view === "collections") {
    const media: MediaFilter = params.media === "videos" ? "videos" : params.media === "photos" ? "photos" : "all";
    const repository = await memberCollections();
    const collections = await repository?.list().catch(() => null) ?? null;
    const selected = collections?.find(c => c.id === params.collection) ?? null;
    if (params.collection && !selected) return <WardrobeUnavailable reason="unavailable" />;
    if (!selected) return <CollectionBrowser collections={collections} media={media} />;
    const results = await repository!.media(selected.id).then(signCollectionMedia).catch(() => null);
    if (!results) return <WardrobeUnavailable reason="unavailable" />;
    const key = selected.mediaIds.join("|");
    return <CollectionBrowser collections={collections} selected={selected} media={media}>
        {media !== "videos" && results.photos.length ? <SavedPhotos key={`photos:${key}`} photos={results.photos} names={names} pro={pro} embedded /> : null}
        {media !== "photos" && results.videos.length ? <VideoLibrary key={`videos:${key}`} videos={results.videos} embedded /> : null}
      </CollectionBrowser>;
  }
  if (params.view === "videos") {
    const videos = await listSavedVideos();
    return videos === null ? <WardrobeUnavailable reason="unavailable" /> : <VideoLibrary videos={videos} />;
  }
  const [photosOnly, looks] = await Promise.all([listSavedPhotos(), listMannequinLooks()]);
  const ordinary=photosOnly?.filter(p=>p.category!=="model-create" && !["library-model","library-scene","library-face","library-garment"].includes(p.category??""));
  const photos = kind === "look" ? looks : ordinary && looks ? [...ordinary, ...looks].sort((a,b) => b.createdAt.localeCompare(a.createdAt)) : null;
  if (photos === null) return <WardrobeUnavailable reason="unavailable" />;
  // ?new=<id>: a photo try-on that just finished opens large.
  return <SavedPhotos key={`${kind}:${params.new ?? ""}`} photos={photos} names={names} kind={kind} openId={params.new ?? null} pro={pro} />;
}

export default function PhotosRoute({ searchParams }: { readonly searchParams: Promise<{ view?: string; new?: string; collection?: string; media?: string }> }) {
  return (
    <Suspense fallback={null}>
      <CurrentPhotos searchParams={searchParams} />
    </Suspense>
  );
}
