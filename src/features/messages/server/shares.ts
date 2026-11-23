import "server-only";
import { visibleToFriends } from "@/features/friends/visible-to-friends";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import type { Garment } from "@/features/garments/types";
import {
  garmentImageServiceFor,
  isGarmentImageStorageConfigured,
} from "@/features/media/server/garment-image-service";
import type { ShareKind } from "@/features/messages/repositories/postgres-message-repository";
import { createPostgresCurrentMemberOutfitRepository } from "@/features/outfits/repositories/postgres-current-member-outfit-repository";
import type { Outfit } from "@/features/outfits/types";
import { isKeptPhotoKey } from "@/features/try-on/photo-prefixes";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { keptTryOnPictures } from "@/features/try-on/server/kept-try-on-pictures";
import { TRY_ON_POLICY } from "@/features/try-on/services/try-on-service";
import { garmentHasPhoto, loadMemberWardrobe } from "@/features/wardrobe/member-wardrobe";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";

// Shared looks, pieces and photos in a conversation (ADR 0095 phase 2). A message keeps only which one
// was shared; what it shows is read here from the sender's wardrobe every time, under the same rules as
// a friend's visit (ADR 0030): a piece kept from friends, a look with such a piece, or anything deleted
// shows as gone (owner, 2026-11-24). A photo is shared by the member choosing to send it (ADR 0078).

export type ShareView =
  | { readonly kind: "look"; readonly name: string; readonly pictureUrl: string | null; readonly pieces: readonly { readonly name: string; readonly imageUrl: string | null }[] }
  | { readonly kind: "piece"; readonly name: string; readonly imageUrl: string | null }
  | { readonly kind: "photo"; readonly imageUrl: string }
  | { readonly kind: ShareKind; readonly gone: true };

export interface ShareRef {
  readonly kind: ShareKind;
  readonly refId: string;
}

interface Owner {
  readonly appUserId: string;
  readonly workspaceId: string;
}

// The workspace of each member, as the owner that reads it.
export async function personalWorkspaces(appUserIds: readonly string[]): Promise<Map<string, Owner>> {
  if (appUserIds.length === 0) return new Map();
  const rows = await runPostgresTransaction((transaction) => transaction.query<{ id: string; owner: string }>(
    `select id, created_by_app_user_id as owner from public.workspaces
      where kind = 'personal' and created_by_app_user_id = any($1::text[])`,
    [appUserIds],
  ));
  return new Map(rows.rows.map((row) => [row.owner, { appUserId: row.owner, workspaceId: row.id }]));
}

const contextOf = (owner: Owner) => ({ appUserId: owner.appUserId, workspaceId: owner.workspaceId, role: "owner" as const });

// What friends may see of a member's wardrobe, with picture addresses.
async function shareableWardrobe(owner: Owner) {
  const context = contextOf(owner);
  const wardrobe = await loadMemberWardrobe({
    ownerId: owner.workspaceId,
    garments: createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context),
    outfits: createPostgresCurrentMemberOutfitRepository(runPostgresTransaction, context),
    resolveImages: isGarmentImageStorageConfigured()
      ? (garments) => garmentImageServiceFor(context).readImageUrls(garments.map((garment) => garment.id))
      : undefined,
  });
  return visibleToFriends(wardrobe.garments, wardrobe.outfits);
}

const pictureOf = (garment: Garment) => (garmentHasPhoto(garment) ? garment.imageUrl : null);

async function lookViews(owner: Owner, looks: readonly Outfit[], garments: readonly Garment[]) {
  const pictures = await keptTryOnPictures(contextOf(owner), looks, garments).catch(() => ({} as Record<string, string>));
  const byId = new Map(garments.map((garment) => [garment.id, garment]));
  return new Map(looks.map((look) => [look.id, {
    kind: "look" as const,
    name: look.name,
    pictureUrl: pictures[look.id] ?? null,
    pieces: look.garmentIds.flatMap((id) => {
      const garment = byId.get(id);
      return garment ? [{ name: garment.name, imageUrl: pictureOf(garment) }] : [];
    }),
  }]));
}

async function photoViews(owner: Owner, ids: readonly string[]): Promise<Map<string, ShareView>> {
  const storage = readSupabaseStorageConfig();
  if (!storage || ids.length === 0) return new Map();
  const tryOns = createPostgresTryOnRepository(runPostgresTransaction, owner.workspaceId);
  const records = await Promise.all(ids.map((id) => tryOns.getById(id)));
  const keys = new Map<string, string>();
  for (const record of records) {
    if (record && record.status === "ready" && isKeptPhotoKey(record.lookKey)
      && record.storageKey?.startsWith(`workspaces/${owner.workspaceId}/`)) keys.set(record.id, record.storageKey);
  }
  const urls = await createSupabaseMediaObjectStore(storage).createSignedReadUrls([...keys.values()], TRY_ON_POLICY.readUrlSeconds);
  const views = new Map<string, ShareView>();
  for (const [id, key] of keys) {
    const url = urls.get(key);
    if (url) views.set(id, { kind: "photo", imageUrl: url });
  }
  return views;
}

// Views of the shares made by one member, by "kind:refId". Anything not found is gone.
export async function resolveShares(owner: Owner | undefined, refs: readonly ShareRef[]): Promise<Map<string, ShareView>> {
  const views = new Map<string, ShareView>();
  const keyOf = (ref: ShareRef) => `${ref.kind}:${ref.refId}`;
  if (owner && refs.length > 0) {
    if (refs.some((ref) => ref.kind !== "photo")) {
      const { garments, looks } = await shareableWardrobe(owner);
      const wanted = new Set(refs.filter((ref) => ref.kind === "look").map((ref) => ref.refId));
      for (const [id, view] of await lookViews(owner, looks.filter((look) => wanted.has(look.id)), garments)) views.set(`look:${id}`, view);
      for (const garment of garments) views.set(`piece:${garment.id}`, { kind: "piece", name: garment.name, imageUrl: pictureOf(garment) });
    }
    const photos = await photoViews(owner, [...new Set(refs.filter((ref) => ref.kind === "photo").map((ref) => ref.refId))]);
    for (const [id, view] of photos) views.set(`photo:${id}`, view);
  }
  return new Map(refs.map((ref) => [keyOf(ref), views.get(keyOf(ref)) ?? { kind: ref.kind, gone: true as const }]));
}

// What the member may share now, for the "+" picker: looks and pieces friends may see. (Photos come from
// the Photos page's own list.)
export async function shareChoices(owner: Owner) {
  const { garments, looks } = await shareableWardrobe(owner);
  const views = await lookViews(owner, looks, garments);
  return {
    looks: looks.map((look) => ({ id: look.id, ...views.get(look.id)! })),
    pieces: garments.map((garment) => ({ id: garment.id, name: garment.name, imageUrl: pictureOf(garment) })),
  };
}

// Whether the member may share this now: their own, and something friends may see.
export async function canShare(owner: Owner, ref: ShareRef): Promise<boolean> {
  const view = (await resolveShares(owner, [ref])).get(`${ref.kind}:${ref.refId}`);
  return Boolean(view && !("gone" in view));
}
