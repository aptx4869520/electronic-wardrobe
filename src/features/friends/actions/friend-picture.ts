"use server";

import { tryOnLimitsFor } from "@/features/try-on/server/member-limits";
import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresFriendPictureRepository } from "@/features/friends/repositories/postgres-friend-picture-repository";
import { createPostgresCurrentMemberOutfitRepository } from "@/features/outfits/repositories/postgres-current-member-outfit-repository";
import { readBody } from "@/features/try-on/body/body-key";
import { tryOnServiceFor } from "@/features/try-on/server/try-on-service-for";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// What friends see of a look (ADR 0078): the default mannequin's picture, or one the member made on
// their own body and chose to share, pinned as it is now.

export type FriendPictureResult =
  | { readonly ok: true; readonly pictureId: string | null }
  | { readonly ok: false; readonly reason: "sign-in-required" | "no-picture" | "failed" };

const OUTFIT_ID = /^outfit_[0-9a-f-]{36}$/;

// Shares the look's finished front picture on this body. The server finds the picture itself from
// the look and the body, so only a picture of this very look can be pinned.
export async function shareLookPicture(input: unknown): Promise<FriendPictureResult> {
  const { lookId, body } = (input ?? {}) as { lookId?: unknown; body?: unknown };
  if (typeof lookId !== "string" || !OUTFIT_ID.test(lookId)) return { ok: false, reason: "failed" };
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, reason: "sign-in-required" };
  try {
    const look = await createPostgresCurrentMemberOutfitRepository(runPostgresTransaction, session.context).getById(lookId);
    const service = tryOnServiceFor(session.context, await tryOnLimitsFor(session.context.workspaceId, session.viewer));
    if (!look || look.garmentIds.length === 0 || !service) return { ok: false, reason: "failed" };
    const picture = await service.peek(look.garmentIds, "front", readBody(body));
    if (picture.status !== "ready") return { ok: false, reason: "no-picture" };
    const pinned = await createPostgresFriendPictureRepository(runPostgresTransaction, session.context.workspaceId)
      .pin(lookId, picture.id);
    if (!pinned) return { ok: false, reason: "no-picture" };
    revalidatePath("/friends");
    return { ok: true, pictureId: picture.id };
  } catch (error) {
    console.warn("Look picture could not be shared:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false, reason: "failed" };
  }
}

// Friends see the default mannequin's picture of the look again.
export async function stopSharingLookPicture(input: unknown): Promise<FriendPictureResult> {
  const lookId = (input as { lookId?: unknown } | null)?.lookId;
  if (typeof lookId !== "string" || !OUTFIT_ID.test(lookId)) return { ok: false, reason: "failed" };
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, reason: "sign-in-required" };
  try {
    const done = await createPostgresFriendPictureRepository(runPostgresTransaction, session.context.workspaceId).pin(lookId, null);
    if (!done) return { ok: false, reason: "failed" };
    revalidatePath("/friends");
    return { ok: true, pictureId: null };
  } catch (error) {
    console.warn("Look picture could not be unshared:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false, reason: "failed" };
  }
}
