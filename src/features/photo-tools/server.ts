import "server-only";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { tryOnLimitsFor } from "@/features/try-on/server/member-limits";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";
import { createFashnPredictions, fashnApiKey } from "@/lib/server/media/fashn-predictions";
import { createFashnImageAgent } from "@/lib/server/media/fashn-image-agent";
import { createFashnUpscaler } from "@/lib/server/media/fashn-upscaler";
import { createPhotoToolService } from "./service";
export async function photoToolsForMember() {
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return null;
  const limits = await tryOnLimitsFor(session.context.workspaceId, session.viewer);
  const storage = readSupabaseStorageConfig(); const key = fashnApiKey();
  if (!storage) return null;
  // Cropping works without a generation key. Paid actions are unavailable until configured.
  return {
    charged: limits.charge, allowed: limits.hd && !!key,
    service: createPhotoToolService({ workspaceId: session.context.workspaceId,
      records: createPostgresTryOnRepository(runPostgresTransaction, session.context.workspaceId),
      store: createSupabaseMediaObjectStore(storage), predictions: createFashnPredictions({ apiKey: key ?? "" }),
      agent: createFashnImageAgent(key ?? ""), upscaler: createFashnUpscaler(key ?? ""), allowed: limits.hd && !!key, charge: limits.charge,
    }),
  };
}
