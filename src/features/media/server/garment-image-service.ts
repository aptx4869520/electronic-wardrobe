import "server-only";
import { createPostgresPointsAccount } from "@/features/credits/credit-ledger";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import { createGarmentImageService, type GarmentImageService } from "@/features/media/services/garment-image-upload";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createFashnPackshotRemover } from "@/lib/server/media/fashn-packshot-remover";
import { fashnApiKey } from "@/lib/server/media/fashn-predictions";
import { createReplicateBackgroundRemover } from "@/lib/server/media/replicate-background-remover";
import { createReplicateDepthEstimator } from "@/lib/server/media/replicate-depth-estimator";
import { createReplicateGarmentMasker } from "@/lib/server/media/replicate-garment-masker";
import {
  createSupabaseMediaObjectStore,
  readSupabaseStorageConfig,
} from "@/lib/server/media/supabase-media-object-store";

export function isGarmentImageStorageConfigured(): boolean {
  return readSupabaseStorageConfig() !== null;
}

// Wires the image service for one verified member. Throws MediaStoreNotConfiguredError when
// Storage is not configured. FASHN is preferred; legacy Replicate or photo-only remains available.
// `charge`: an uploaded photo costs points (ADR 0082); false for a member the owner lets try on freely.
export function garmentImageServiceFor(context: AuthorizedPersonalWorkspaceContext, options: { readonly charge?: boolean } = {}): GarmentImageService {
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  const fashn = fashnApiKey();
  return createGarmentImageService({
    context,
    media: createPostgresCurrentMemberGarmentMediaRepository(runPostgresTransaction, context),
    store: createSupabaseMediaObjectStore(readSupabaseStorageConfig()),
    // Uploads are free (ADR 0099): the photo is cut out, not redrawn; a packshot is a paid touch-up,
    // made from the original kept beside the cutout. Without Replicate, FASHN's packshot is the fallback.
    remover: token ? createReplicateBackgroundRemover({ token }) : fashn ? createFashnPackshotRemover({ apiKey: fashn }) : null,
    photoRemover: null,
    keepOriginal: fashn !== null,
    masker: token ? createReplicateGarmentMasker({ token }) : null,
    depth: token ? createReplicateDepthEstimator({ token }) : null,
    garments: createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context),
    points: options.charge === false ? null : createPostgresPointsAccount(runPostgresTransaction, context.workspaceId),
  });
}

const WARM_UP_INTERVAL_MS = 3 * 60 * 1000;
let lastWarmUpAt = 0;

// Best effort and per server instance: enough to keep a cold model from adding a minute to the
// first upload after an idle period, without paying for a warm-up on every page view.
export async function warmUpGarmentPhotoModels(): Promise<void> {
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  // The masker also serves the photo's own cutout made beside a packshot (ADR 0074).
  if (!token || Date.now() - lastWarmUpAt < WARM_UP_INTERVAL_MS) return;
  lastWarmUpAt = Date.now();
  await createReplicateGarmentMasker({ token }).warmUp();
}

