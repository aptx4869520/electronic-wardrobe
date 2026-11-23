import "server-only";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import { createPostgresPointsReader } from "@/features/credits/credit-ledger";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { createPhotoTryOnService } from "@/features/try-on/services/photo-try-on-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createFashnPredictions, fashnApiKey } from "@/lib/server/media/fashn-predictions";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";

export function photoTryOnServiceFor(context: AuthorizedPersonalWorkspaceContext, limits: { daily: number | null; site: number | null; charge?: boolean; hd?: boolean }) {
  const apiKey = fashnApiKey(); const storage = readSupabaseStorageConfig();
  if (!apiKey || !storage) return null;
  return createPhotoTryOnService({ workspaceId: context.workspaceId,
    tryOns: createPostgresTryOnRepository(runPostgresTransaction, context.workspaceId),
    garments: createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context),
    media: createPostgresCurrentMemberGarmentMediaRepository(runPostgresTransaction, context),
    store: createSupabaseMediaObjectStore(storage), predictions: createFashnPredictions({ apiKey }),
    dailyLimit: limits.daily, siteDailyLimit: limits.site, hd: limits.hd ?? false,
    points: limits.charge === false ? null : createPostgresPointsReader(runPostgresTransaction, context.workspaceId),
  });
}
