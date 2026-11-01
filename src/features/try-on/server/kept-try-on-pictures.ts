import "server-only";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import type { Garment } from "@/features/garments/types";
import { createPostgresCurrentMemberGarmentMediaRepository } from "@/features/media/repositories/postgres-current-member-garment-media-repository";
import type { Outfit } from "@/features/outfits/types";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { TRY_ON_POLICY } from "@/features/try-on/services/try-on-service";
import { planTryOn } from "@/features/try-on/try-on-plan";
import { fashnApiKey } from "@/lib/server/media/fashn-predictions";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import {
  createSupabaseMediaObjectStore,
  readSupabaseStorageConfig,
} from "@/lib/server/media/supabase-media-object-store";

// Signed URLs of the try-on pictures already made for these looks in a workspace (ADR 0026, 0030).
// Nothing is started: a friend looking at someone's looks never spends that person's try-ons.
export async function keptTryOnPictures(
  context: Pick<AuthorizedPersonalWorkspaceContext, "appUserId" | "workspaceId" | "role">,
  looks: readonly Outfit[],
  garments: readonly Garment[],
): Promise<Readonly<Record<string, string>>> {
  const storage = readSupabaseStorageConfig();
  if (!storage || looks.length === 0) return {};
  const byId = new Map(garments.map((garment) => [garment.id, garment]));
  const images = await createPostgresCurrentMemberGarmentMediaRepository(runPostgresTransaction, context as AuthorizedPersonalWorkspaceContext)
    .listGarmentImages([...byId.keys()]);
  const keyOfLook = new Map<string, string>();
  for (const look of looks) {
    const plan = planTryOn(look.garmentIds.flatMap((id) => {
      const garment = byId.get(id);
      const imageKey = images.get(id)?.front?.storageKey;
      return garment && imageKey
        ? [{
            id,
            category: garment.category,
            // Both are part of the key: a bag's kind, and a laid-on piece's kind and sizes (ADR 0047, 0052).
            subcategory: garment.subcategory ?? null,
            name: garment.name,
            color: garment.color ?? null,
            material: garment.material ?? null,
            imageKey,
            measurements: garment.measurements ?? null,
          }]
        : [];
    }), "front", undefined, { fashn: Boolean(fashnApiKey()) });
    if (plan) keyOfLook.set(look.id, plan.key);
  }
  const ready = await createPostgresTryOnRepository(runPostgresTransaction, context.workspaceId)
    .findReadyByKeys([...new Set(keyOfLook.values())]);
  const pictureKeyOf = new Map(ready.flatMap((record) => (record.storageKey ? [[record.lookKey, record.storageKey] as const] : [])));
  const urls = await createSupabaseMediaObjectStore(storage)
    .createSignedReadUrls([...pictureKeyOf.values()], TRY_ON_POLICY.readUrlSeconds);
  const pictures: Record<string, string> = {};
  for (const [lookId, lookKey] of keyOfLook) {
    const storageKey = pictureKeyOf.get(lookKey);
    const url = storageKey && urls.get(storageKey);
    if (url) pictures[lookId] = url;
  }
  return pictures;
}
