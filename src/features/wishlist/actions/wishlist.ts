"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresSavedPieceRepository } from "@/features/wishlist/repositories/postgres-saved-piece-repository";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

const GARMENT_ID = /^garment_[0-9a-f-]{36}$/;

export type WishlistActionResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

// Saves a friend's piece to the member's Wishlist, or takes it off (ADR 0045).
export async function setPieceSaved(input: unknown): Promise<WishlistActionResult> {
  const { garmentId, saved } = (input ?? {}) as { garmentId?: unknown; saved?: unknown };
  if (typeof garmentId !== "string" || !GARMENT_ID.test(garmentId) || typeof saved !== "boolean") {
    return { ok: false, message: "This piece could not be found." };
  }
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, message: "Sign in to save pieces." };
  try {
    const repository = createPostgresSavedPieceRepository(runPostgresTransaction, session.context.appUserId);
    if (saved) {
      if (!(await repository.save(garmentId))) return { ok: false, message: "This piece is no longer shared with you." };
    } else {
      await repository.remove(garmentId);
    }
    revalidatePath("/closet");
    return { ok: true };
  } catch {
    return { ok: false, message: "Saving is unavailable right now. Try again soon." };
  }
}
