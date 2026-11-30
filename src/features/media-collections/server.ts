import "server-only";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";
import { isKeptPhotoKey } from "@/features/try-on/photo-prefixes";
import { isVideoSize, type SavedVideo } from "@/features/try-on/services/look-video-service";
import type { SavedPhoto } from "@/features/try-on/photo-try-on-types";
import { photoCategory } from "@/features/photo-tools/options";
import { createCollectionRepository, type CollectionMediaRow } from "./repository";
export async function memberCollections() {
  const session=await getPersonalWorkspaceSession();
  return session.kind==="authenticated" ? createCollectionRepository(runPostgresTransaction,session.context.workspaceId) : null;
}
// Sign only server-loaded, workspace-checked rows. Never accept storage keys from the browser.
export async function signCollectionMedia(rows: readonly CollectionMediaRow[]) {
  const storage=readSupabaseStorageConfig();if(!storage)throw Error("Media unavailable");
  const images=rows.filter(r=>!r.look_key.startsWith("video1|")), clips=rows.filter(r=>r.look_key.startsWith("video1|"));
  const [photoUrls,videoUrls]=await Promise.all([
    createSupabaseMediaObjectStore(storage).createSignedReadUrls(images.map(r=>r.storage_key),3600),
    createSupabaseMediaObjectStore({...storage,bucket:"look-videos"}).createSignedReadUrls(clips.map(r=>r.storage_key),3600),
  ]);
  const photos: SavedPhoto[]=images.flatMap(r=>{const imageUrl=photoUrls.get(r.storage_key);return imageUrl?[{id:r.id,imageUrl,createdAt:r.updated_at.toISOString(),garmentIds:r.garment_ids,category:photoCategory(r.look_key),...(!isKeptPhotoKey(r.look_key)?{side:r.look_key.startsWith("back5|")?"back" as const:"front" as const}:{})}]:[];});
  const videos: SavedVideo[]=clips.flatMap(r=>{const videoUrl=videoUrls.get(r.storage_key),size=r.look_key.split("|")[2];return videoUrl&&isVideoSize(size)?[{id:r.id,videoUrl,size,createdAt:r.updated_at.toISOString()}]:[];});
  return {photos,videos};
}
