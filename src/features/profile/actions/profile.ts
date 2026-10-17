"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresProfileRepository } from "@/features/profile/repositories/postgres-profile-repository";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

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
