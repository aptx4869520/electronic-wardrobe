"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { getMessages } from "@/i18n/server";
import { createPostgresProfileRepository } from "@/features/profile/repositories/postgres-profile-repository";
import {
  MAX_AVATAR_UPLOAD_BYTES,
  avatarAddress,
  avatarObjectKey,
  normalizeAvatar,
} from "@/features/profile/server/avatar";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";

export type UpdateProfileActionResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string };

// Saves the signed-in member's name, @username and bio (ADR 0031). The member comes from the
// verified session only.
export async function updateProfile(input: unknown): Promise<UpdateProfileActionResult> {
  const t = (await getMessages()).people.profile.actions;
  const { displayName, username, bio } = (input ?? {}) as { displayName?: unknown; username?: unknown; bio?: unknown };
  if (typeof displayName !== "string" || typeof username !== "string" || typeof bio !== "string") {
    return { ok: false, message: t.checkFields };
  }
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, message: t.signInEdit };
  try {
    const result = await createPostgresProfileRepository(runPostgresTransaction, session.context.appUserId)
      .update({ displayName, username, bio });
    if (result === "username-taken") return { ok: false, message: t.usernameTaken };
    if (result === "invalid") {
      return {
        ok: false,
        message: t.invalid,
      };
    }
    revalidatePath("/profile");
    return { ok: true };
  } catch {
    return { ok: false, message: t.saveUnavailable };
  }
}

// Replaces the member's picture with one they chose (2026-10-23). The browser sends it already
// shrunk; the server makes the square WebP that is kept, so whatever arrives is checked here.
export async function updateAvatar(form: FormData): Promise<UpdateProfileActionResult> {
  const t = (await getMessages()).people.profile.actions;
  const file = form.get("avatar");
  if (!(file instanceof Blob) || file.size === 0) return { ok: false, message: t.choosePicture };
  if (file.size > MAX_AVATAR_UPLOAD_BYTES) return { ok: false, message: t.pictureTooLarge };
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, message: t.signInPicture };
  const picture = await normalizeAvatar(new Uint8Array(await file.arrayBuffer()));
  if (!picture) return { ok: false, message: t.notReadable };
  const { appUserId } = session.context;
  try {
    await createSupabaseMediaObjectStore(readSupabaseStorageConfig()).write(avatarObjectKey(appUserId), picture, "image/webp");
    await createPostgresProfileRepository(runPostgresTransaction, appUserId).setAvatarUrl(avatarAddress(appUserId, picture));
    revalidatePath("/profile");
    return { ok: true };
  } catch {
    return { ok: false, message: t.pictureUnavailable };
  }
}
