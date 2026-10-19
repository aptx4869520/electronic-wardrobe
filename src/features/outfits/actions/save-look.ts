"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresCurrentMemberOutfitRepository } from "@/features/outfits/repositories/postgres-current-member-outfit-repository";
import { OutfitValidationError, validateLookDraft } from "@/features/outfits/services/save-outfit";
import type { Outfit } from "@/features/outfits/types";
import { toOutfitView } from "@/features/wardrobe/member-wardrobe";
import {
  RepositoryConflictError,
  RepositoryEntityNotFoundError,
  RepositoryValidationError,
} from "@/lib/errors/repository-error";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

export type SaveLookResult =
  | { readonly ok: true; readonly look: Outfit }
  | { readonly ok: false; readonly reason: "sign-in-required" | "invalid" | "failed"; readonly message: string };

const OUTFIT_ID_PATTERN = /^outfit_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_ID_LENGTH = 128;

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value)
    && value.length <= 100
    && value.every((item) => typeof item === "string" && item.length <= MAX_ID_LENGTH);
}

// Saves a look to the signed-in member's workspace. The workspace comes from the verified
// session only; the client supplies the look's own ID (for safe retries), name, and pieces.
export async function saveLook(input: unknown): Promise<SaveLookResult> {
  const draft = input as { id?: unknown; name?: unknown; garmentIds?: unknown } | null;
  if (
    !draft
    || typeof draft.id !== "string"
    || !OUTFIT_ID_PATTERN.test(draft.id)
    || typeof draft.name !== "string"
    || draft.name.length > 500
    || !isStringArray(draft.garmentIds)
  ) {
    return { ok: false, reason: "invalid", message: "This look could not be saved." };
  }

  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") {
    return { ok: false, reason: "sign-in-required", message: "Sign in to save looks." };
  }
  if (session.kind !== "authenticated") {
    return { ok: false, reason: "failed", message: "Saving is unavailable right now. Try again soon." };
  }

  try {
    const garmentRepository = createPostgresCurrentMemberGarmentRepository(
      runPostgresTransaction,
      session.context,
    );
    const garments = await Promise.all(
      [...new Set(draft.garmentIds)].map((id) => garmentRepository.getById(id)),
    );
    const look = validateLookDraft(
      { name: draft.name, garmentIds: draft.garmentIds },
      garments.filter((garment) => garment !== null),
    );
    const outfit = await createPostgresCurrentMemberOutfitRepository(
      runPostgresTransaction,
      session.context,
    ).create({ id: draft.id, name: look.name, garmentIds: look.garmentIds });

    return {
      ok: true,
      look: toOutfitView(outfit, session.context.workspaceId, new Set(outfit.garmentIds)),
    };
  } catch (error) {
    if (error instanceof OutfitValidationError) {
      return { ok: false, reason: "invalid", message: error.message };
    }
    if (error instanceof RepositoryValidationError || error instanceof RepositoryConflictError) {
      return { ok: false, reason: "invalid", message: "This look could not be saved. Refresh and try again." };
    }
    return { ok: false, reason: "failed", message: "Saving is unavailable right now. Try again soon." };
  }
}

export type DeleteLookResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

// Deletes one of the signed-in member's saved looks; its pieces stay in the wardrobe.
export async function deleteLook(input: unknown): Promise<DeleteLookResult> {
  const lookId = (input as { lookId?: unknown } | null)?.lookId;
  if (typeof lookId !== "string" || lookId.length > MAX_ID_LENGTH || !lookId.startsWith("outfit_")) {
    return { ok: false, message: "This look could not be found." };
  }
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, message: "Sign in to manage your looks." };
  try {
    await createPostgresCurrentMemberOutfitRepository(runPostgresTransaction, session.context).remove(lookId);
  } catch (error) {
    if (!(error instanceof RepositoryEntityNotFoundError)) {
      return { ok: false, message: "Deleting is unavailable right now. Try again soon." };
    }
  }
  revalidatePath("/model");
  revalidatePath("/outfits");
  return { ok: true };
}
