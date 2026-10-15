import "server-only";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import { createGarmentImageService, type GarmentImageService } from "@/features/media/services/garment-image-upload";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createReplicateBackgroundRemover } from "@/lib/server/media/replicate-background-remover";
import {
  createSupabaseMediaObjectStore,
  readSupabaseStorageConfig,
} from "@/lib/server/media/supabase-media-object-store";

export function isGarmentImageStorageConfigured(): boolean {
  return readSupabaseStorageConfig() !== null;
}

// Wires the image service for one verified member. Throws MediaStoreNotConfiguredError when
// Storage is not configured; without a Replicate token, uploads keep the photo (ADR 0011).
export function garmentImageServiceFor(context: AuthorizedPersonalWorkspaceContext): GarmentImageService {
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  return createGarmentImageService({
    context,
    media: createPostgresCurrentMemberGarmentMediaRepository(runPostgresTransaction, context),
    store: createSupabaseMediaObjectStore(readSupabaseStorageConfig()),
    remover: token ? createReplicateBackgroundRemover({ token }) : null,
  });
}
