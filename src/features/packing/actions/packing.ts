"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresPackingRepository } from "@/features/packing/repositories/postgres-packing-repository";
import { RepositoryValidationError } from "@/lib/errors/repository-error";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { getMessages } from "@/i18n/server";
import { fullMessage } from "@/features/credits/server/room-check";

// Packing lists (ADR 0099), changed from the Packing page. Each answers ok or a sentence to show.

export type PackingActionResult = { readonly ok: true; readonly id?: string } | { readonly ok: false; readonly message: string };

// `invalid` names which sentence of the member's language answers a rejected input.
type InvalidKey = "nameAndDates" | "cannotRepack" | "listNotFound" | "pieceNotOnList" | "pieceNotTicked";

async function withRepository(work: (repository: ReturnType<typeof createPostgresPackingRepository>) => Promise<PackingActionResult>, invalidKey: InvalidKey): Promise<PackingActionResult> {
  const t = (await getMessages()).compose.packingActions;
  const invalid = t[invalidKey];
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, message: t.signIn };
  try {
    const result = await work(createPostgresPackingRepository(runPostgresTransaction, session.context));
    revalidatePath("/packing");
    return result;
  } catch (error) {
    if (error instanceof RepositoryValidationError) return { ok: false, message: invalid };
    console.warn("Packing list update failed:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false, message: t.unavailable };
  }
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

export async function createPackingList(input: unknown): Promise<PackingActionResult> {
  const draft = (input ?? {}) as Record<string, unknown>;
  const full = await fullMessage("packingLists");
  if (full) return { ok: false, message: full };
  return withRepository(async (repository) => ({
    ok: true,
    id: await repository.create({ name: text(draft.name), startsOn: text(draft.startsOn), endsOn: text(draft.endsOn) }),
  }), "nameAndDates");
}

// A past trip packed again: a new list with the same pieces, none ticked.
export async function repackPackingList(input: unknown): Promise<PackingActionResult> {
  const draft = (input ?? {}) as Record<string, unknown>;
  const full = await fullMessage("packingLists");
  if (full) return { ok: false, message: full };
  return withRepository(async (repository) => ({
    ok: true,
    id: await repository.copy(text(draft.listId), { name: text(draft.name), startsOn: text(draft.startsOn), endsOn: text(draft.endsOn) }),
  }), "cannotRepack");
}

export async function updatePackingList(input: unknown): Promise<PackingActionResult> {
  const draft = (input ?? {}) as Record<string, unknown>;
  return withRepository(async (repository) => {
    await repository.update(text(draft.listId), { name: text(draft.name), startsOn: text(draft.startsOn), endsOn: text(draft.endsOn) });
    return { ok: true };
  }, "nameAndDates");
}

export async function deletePackingList(input: unknown): Promise<PackingActionResult> {
  const draft = (input ?? {}) as Record<string, unknown>;
  return withRepository(async (repository) => {
    await repository.remove(text(draft.listId));
    return { ok: true };
  }, "listNotFound");
}

export async function setPackingPiece(input: unknown): Promise<PackingActionResult> {
  const draft = (input ?? {}) as Record<string, unknown>;
  return withRepository(async (repository) => {
    await repository.setPiece(text(draft.listId), text(draft.garmentId), draft.onList === true);
    return { ok: true };
  }, "pieceNotOnList");
}

export async function setPackingPacked(input: unknown): Promise<PackingActionResult> {
  const draft = (input ?? {}) as Record<string, unknown>;
  return withRepository(async (repository) => {
    await repository.setPacked(text(draft.listId), text(draft.garmentId), draft.packed === true);
    return { ok: true };
  }, "pieceNotTicked");
}
