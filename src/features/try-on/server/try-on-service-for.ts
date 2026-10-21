import "server-only";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { createTryOnService, type TryOnService } from "@/features/try-on/services/try-on-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createReplicatePredictions } from "@/lib/server/media/replicate-predictions";
import { createReplicateDepthEstimator } from "@/lib/server/media/replicate-depth-estimator";
import {
  createSupabaseMediaObjectStore,
  readSupabaseStorageConfig,
} from "@/lib/server/media/supabase-media-object-store";

// Wires try-on for one verified member, or null when Storage or Replicate is not configured.
export function tryOnServiceFor(context: AuthorizedPersonalWorkspaceContext): TryOnService | null {
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  const storage = readSupabaseStorageConfig();
  if (!token || !storage) return null;
  return createTryOnService({
    workspaceId: context.workspaceId,
    tryOns: createPostgresTryOnRepository(runPostgresTransaction, context.workspaceId),
    garments: createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context),
    media: createPostgresCurrentMemberGarmentMediaRepository(runPostgresTransaction, context),
    store: createSupabaseMediaObjectStore(storage),
    predictions: createReplicatePredictions({ token }),
    depth: createReplicateDepthEstimator({ token }),
  });
}
