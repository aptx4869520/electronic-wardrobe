"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresSavedPieceRepository } from "@/features/wishlist/repositories/postgres-saved-piece-repository";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { getMessages } from "@/i18n/server";

const GARMENT_ID = /^garment_[0-9a-f-]{36}$/;

export type WishlistActionResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

// Saves a friend's piece to the member's Wishlist, or takes it off (ADR 0045).
export async function setPieceSaved(input: unknown): Promise<WishlistActionResult> {
  const t = (await getMessages()).closet.wishActions;
  const { garmentId, saved } = (input ?? {}) as { garmentId?: unknown; saved?: unknown };
  if (typeof garmentId !== "string" || !GARMENT_ID.test(garmentId) || typeof saved !== "boolean") {
    return { ok: false, message: t.pieceNotFound };
  }
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, message: t.signInSave };
  try {
    const repository = createPostgresSavedPieceRepository(runPostgresTransaction, session.context.appUserId);
    if (saved) {
      if (!(await repository.save(garmentId))) return { ok: false, message: t.noLongerShared };
    } else {
      await repository.remove(garmentId);
    }
    revalidatePath("/closet");
    return { ok: true };
  } catch {
    return { ok: false, message: t.saveUnavailable };
  }
}
