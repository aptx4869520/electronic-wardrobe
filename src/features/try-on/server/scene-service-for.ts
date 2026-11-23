import "server-only";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { createSceneService } from "@/features/try-on/services/scene-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createReplicatePredictions } from "@/lib/server/media/replicate-predictions";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";

// "Change the scene" for one verified member (ADR 0103), or null when Storage or Replicate is not set up.
export function sceneServiceFor(context: AuthorizedPersonalWorkspaceContext, options: { readonly allowed: boolean; readonly charge: boolean }) {
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  const storage = readSupabaseStorageConfig();
  if (!token || !storage) return null;
  return createSceneService({
    workspaceId: context.workspaceId,
    tryOns: createPostgresTryOnRepository(runPostgresTransaction, context.workspaceId),
    store: createSupabaseMediaObjectStore(storage),
    predictions: createReplicatePredictions({ token }),
    allowed: options.allowed,
    charge: options.charge,
  });
}
