import "server-only";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import type { MemberTier } from "@/features/credits/pricing";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { createLookVideoService, VIDEO_SIZES, type VideoSize } from "@/features/try-on/services/look-video-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createFashnPredictions, fashnApiKey } from "@/lib/server/media/fashn-predictions";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";

export const LOOK_VIDEOS_BUCKET = "look-videos";

// The sizes a member may make (ADR 0103): 5 s 720p for Plus and Pro, 1080p for Pro; all for an account
// without limits.
export function videoSizesFor(tier: MemberTier, unlimited: boolean): readonly VideoSize[] {
  return (Object.keys(VIDEO_SIZES) as VideoSize[]).filter((size) => unlimited || (VIDEO_SIZES[size].tiers as readonly MemberTier[]).includes(tier));
}

export function lookVideoServiceFor(context: AuthorizedPersonalWorkspaceContext, options: { readonly allowed: readonly VideoSize[]; readonly charge: boolean }) {
  const apiKey = fashnApiKey(); const storage = readSupabaseStorageConfig();
  if (!apiKey || !storage) return null;
  return createLookVideoService({
    workspaceId: context.workspaceId,
    tryOns: createPostgresTryOnRepository(runPostgresTransaction, context.workspaceId),
    photos: createSupabaseMediaObjectStore(storage),
    videos: createSupabaseMediaObjectStore({ ...storage, bucket: LOOK_VIDEOS_BUCKET }),
    predictions: createFashnPredictions({ apiKey }),
    allowed: options.allowed,
    charge: options.charge,
  });
}
