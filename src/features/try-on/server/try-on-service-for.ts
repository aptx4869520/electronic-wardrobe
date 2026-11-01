import "server-only";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { bodyMannequin } from "@/features/try-on/server/body-mannequin";
import { createTryOnService, type TryOnService } from "@/features/try-on/services/try-on-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createFashnPredictions, fashnApiKey, withFashn } from "@/lib/server/media/fashn-predictions";
import { createReplicatePredictions } from "@/lib/server/media/replicate-predictions";
import {
  createSupabaseMediaObjectStore,
  readSupabaseStorageConfig,
} from "@/lib/server/media/supabase-media-object-store";

// Wires try-on for one verified member, or null when Storage or Replicate is not configured.
// `limits`: that member's daily limit and the site's (limitsFor), null for none; the policy's when left out.
export function tryOnServiceFor(
  context: AuthorizedPersonalWorkspaceContext,
  limits?: { readonly daily: number | null; readonly site: number | null },
): TryOnService | null {
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  const storage = readSupabaseStorageConfig();
  if (!token || !storage) return null;
  // Tops and bottoms are put on by FASHN when it has a key, else by IDM-VTON (ADR 0057).
  const fashnKey = fashnApiKey();
  const replicate = createReplicatePredictions({ token });
  return createTryOnService({
    workspaceId: context.workspaceId,
    tryOns: createPostgresTryOnRepository(runPostgresTransaction, context.workspaceId),
    garments: createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context),
    media: createPostgresCurrentMemberGarmentMediaRepository(runPostgresTransaction, context),
    store: createSupabaseMediaObjectStore(storage),
    predictions: fashnKey ? withFashn(replicate, createFashnPredictions({ apiKey: fashnKey })) : replicate,
    fashnTryOn: Boolean(fashnKey),
    mannequins: bodyMannequin,
    dailyLimit: limits?.daily,
    siteDailyLimit: limits?.site,
  });
}
