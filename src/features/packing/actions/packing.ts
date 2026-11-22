"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresPackingRepository } from "@/features/packing/repositories/postgres-packing-repository";
import { RepositoryValidationError } from "@/lib/errors/repository-error";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// Packing lists (ADR 0099), changed from the Packing page. Each answers ok or a sentence to show.

export type PackingActionResult = { readonly ok: true; readonly id?: string } | { readonly ok: false; readonly message: string };

const SIGN_IN = { ok: false, message: "Sign in to keep packing lists." } as const;
const UNAVAILABLE = { ok: false, message: "Packing lists are unavailable right now. Try again soon." } as const;

async function withRepository(work: (repository: ReturnType<typeof createPostgresPackingRepository>) => Promise<PackingActionResult>, invalid: string): Promise<PackingActionResult> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return SIGN_IN;
  try {
    const result = await work(createPostgresPackingRepository(runPostgresTransaction, session.context));
    revalidatePath("/packing");
    return result;
  } catch (error) {
    if (error instanceof RepositoryValidationError) return { ok: false, message: invalid };
    console.warn("Packing list update failed:", (error as Error)?.name, (error as Error)?.message);
    return UNAVAILABLE;
  }
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

export async function createPackingList(input: unknown): Promise<PackingActionResult> {
  const draft = (input ?? {}) as Record<string, unknown>;
  return withRepository(async (repository) => ({
    ok: true,
    id: await repository.create({ name: text(draft.name), startsOn: text(draft.startsOn), endsOn: text(draft.endsOn) }),
  }), "Give the list a name, and an end day after its start.");
}

// A past trip packed again: a new list with the same pieces, none ticked.
export async function repackPackingList(input: unknown): Promise<PackingActionResult> {
  const draft = (input ?? {}) as Record<string, unknown>;
  return withRepository(async (repository) => ({
    ok: true,
    id: await repository.copy(text(draft.listId), { name: text(draft.name), startsOn: text(draft.startsOn), endsOn: text(draft.endsOn) }),
  }), "That list could not be packed again.");
}

export async function updatePackingList(input: unknown): Promise<PackingActionResult> {
  const draft = (input ?? {}) as Record<string, unknown>;
  return withRepository(async (repository) => {
    await repository.update(text(draft.listId), { name: text(draft.name), startsOn: text(draft.startsOn), endsOn: text(draft.endsOn) });
    return { ok: true };
  }, "Give the list a name, and an end day after its start.");
}

export async function deletePackingList(input: unknown): Promise<PackingActionResult> {
  const draft = (input ?? {}) as Record<string, unknown>;
  return withRepository(async (repository) => {
    await repository.remove(text(draft.listId));
    return { ok: true };
  }, "That list could not be found.");
}

export async function setPackingPiece(input: unknown): Promise<PackingActionResult> {
  const draft = (input ?? {}) as Record<string, unknown>;
  return withRepository(async (repository) => {
    await repository.setPiece(text(draft.listId), text(draft.garmentId), draft.onList === true);
    return { ok: true };
  }, "That piece could not be put on the list.");
}

export async function setPackingPacked(input: unknown): Promise<PackingActionResult> {
  const draft = (input ?? {}) as Record<string, unknown>;
  return withRepository(async (repository) => {
    await repository.setPacked(text(draft.listId), text(draft.garmentId), draft.packed === true);
    return { ok: true };
  }, "That piece could not be ticked.");
}
