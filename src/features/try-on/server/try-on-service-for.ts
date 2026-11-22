import "server-only";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import { createPostgresPointsReader } from "@/features/credits/credit-ledger";
import { createPostgresWishRepository } from "@/features/wishlist/repositories/postgres-wish-repository";
import { wishImageKey } from "@/features/wishlist/server/wish-image";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { bodyMannequin } from "@/features/try-on/server/body-mannequin";
import { createTryOnService, type TryOnService } from "@/features/try-on/services/try-on-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createFashnPredictions, fashnApiKey } from "@/lib/server/media/fashn-predictions";
import {
  createSupabaseMediaObjectStore,
  readSupabaseStorageConfig,
} from "@/lib/server/media/supabase-media-object-store";

// Wires try-on for one verified member, or null when Storage or FASHN is not configured: every step runs
// on FASHN (ADR 0081), so without its key there is no try-on.
// `limits`: that member's daily limit and the site's (limitsFor), null for none; the policy's when left out.
export function tryOnServiceFor(
  context: AuthorizedPersonalWorkspaceContext,
  limits?: { readonly daily: number | null; readonly site: number | null; readonly charge?: boolean },
): TryOnService | null {
  const fashnKey = fashnApiKey();
  const storage = readSupabaseStorageConfig();
  if (!fashnKey || !storage) return null;
  return createTryOnService({
    workspaceId: context.workspaceId,
    tryOns: createPostgresTryOnRepository(runPostgresTransaction, context.workspaceId),
    garments: createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context),
    media: createPostgresCurrentMemberGarmentMediaRepository(runPostgresTransaction, context),
    wishes: {
      get: (id) => createPostgresWishRepository(runPostgresTransaction, context).get(id),
      imageKey: (id) => wishImageKey(context.workspaceId, id),
    },
    store: createSupabaseMediaObjectStore(storage),
    predictions: createFashnPredictions({ apiKey: fashnKey }),
    mannequins: bodyMannequin,
    dailyLimit: limits?.daily,
    siteDailyLimit: limits?.site,
    // Paid in points (ADR 0082) unless the member is one the owner lets try on freely.
    points: limits?.charge === false ? null : createPostgresPointsReader(runPostgresTransaction, context.workspaceId),
  });
}
