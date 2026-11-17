import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresPointsAccount } from "@/features/credits/credit-ledger";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import { garmentImageServiceFor } from "@/features/media/server/garment-image-service";
import {
  createGarmentTouchUpService,
  type GarmentTouchUpService,
  type TouchUpJob,
  type TouchUpSigner,
} from "@/features/media/services/garment-touch-up";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createFashnPredictions, fashnApiKey, withFashn } from "@/lib/server/media/fashn-predictions";
import { createReplicatePredictions } from "@/lib/server/media/replicate-predictions";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";

// Signs touch-up jobs with a key derived from the Storage service key, which only the server holds.
export function touchUpSigner(secret: string): TouchUpSigner {
  const key = createHash("sha256").update(`touch-up-job:${secret}`).digest();
  const mac = (body: string) => createHmac("sha256", key).update(body).digest("base64url");
  return {
    sign(job: TouchUpJob) {
      const body = Buffer.from(JSON.stringify(job)).toString("base64url");
      return `${body}.${mac(body)}`;
    },
    verify(token: string) {
      const [body, signature] = token.split(".");
      if (!body || !signature) return null;
      const expected = Buffer.from(mac(body));
      const given = Buffer.from(signature);
      if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
      try {
        return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TouchUpJob;
      } catch {
        return null;
      }
    },
  };
}

// Wires touch-ups for one verified member, or null when Storage or Replicate is not configured.
// `charge`: paid in points (ADR 0082); false for a member the owner lets try on freely.
export function garmentTouchUpFor(context: AuthorizedPersonalWorkspaceContext, options: { readonly charge?: boolean } = {}): GarmentTouchUpService | null {
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  const storage = readSupabaseStorageConfig();
  if (!token || !storage) return null;
  const fashn = fashnApiKey();
  const replicate = createReplicatePredictions({ token });
  return createGarmentTouchUpService({
    workspaceId: context.workspaceId,
    garments: createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context),
    media: createPostgresCurrentMemberGarmentMediaRepository(runPostgresTransaction, context),
    store: createSupabaseMediaObjectStore(storage),
    // With FASHN, a piece kept with its original is touched up by redrawing its packshot (ADR 0075).
    predictions: fashn ? withFashn(replicate, createFashnPredictions({ apiKey: fashn })) : replicate,
    packshot: fashn !== null,
    images: garmentImageServiceFor(context),
    signer: touchUpSigner(storage.serviceKey),
    points: options.charge === false ? null : createPostgresPointsAccount(runPostgresTransaction, context.workspaceId),
  });
}
