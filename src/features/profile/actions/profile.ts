"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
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
  const { displayName, username, bio } = (input ?? {}) as { displayName?: unknown; username?: unknown; bio?: unknown };
  if (typeof displayName !== "string" || typeof username !== "string" || typeof bio !== "string") {
    return { ok: false, message: "Check the fields and try again." };
  }
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, message: "Sign in to edit your profile." };
  try {
    const result = await createPostgresProfileRepository(runPostgresTransaction, session.context.appUserId)
      .update({ displayName, username, bio });
    if (result === "username-taken") return { ok: false, message: "That username is taken. Try another." };
    if (result === "invalid") {
      return {
        ok: false,
        message: "Name is required (up to 60 characters); usernames are 3–30 lowercase letters, numbers, _ or .; bios up to 160.",
      };
    }
    revalidatePath("/profile");
    return { ok: true };
  } catch {
    return { ok: false, message: "Saving is unavailable right now. Try again soon." };
  }
}

// Replaces the member's picture with one they chose (2026-10-23). The browser sends it already
// shrunk; the server makes the square WebP that is kept, so whatever arrives is checked here.
export async function updateAvatar(form: FormData): Promise<UpdateProfileActionResult> {
  const file = form.get("avatar");
  if (!(file instanceof Blob) || file.size === 0) return { ok: false, message: "Choose a picture." };
  if (file.size > MAX_AVATAR_UPLOAD_BYTES) return { ok: false, message: "That picture is too large. Try another." };
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, message: "Sign in to change your picture." };
  const picture = await normalizeAvatar(new Uint8Array(await file.arrayBuffer()));
  if (!picture) return { ok: false, message: "That file is not a picture we can read. Try a JPEG or PNG." };
  const { appUserId } = session.context;
  try {
    await createSupabaseMediaObjectStore(readSupabaseStorageConfig()).write(avatarObjectKey(appUserId), picture, "image/webp");
    await createPostgresProfileRepository(runPostgresTransaction, appUserId).setAvatarUrl(avatarAddress(appUserId, picture));
    revalidatePath("/profile");
    return { ok: true };
  } catch {
    return { ok: false, message: "Changing your picture is unavailable right now. Try again soon." };
  }
}
