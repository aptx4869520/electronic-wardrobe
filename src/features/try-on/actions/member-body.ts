"use server";

import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { bodyId, DEFAULT_BODY_ID, holdBody, readBody } from "@/features/try-on/body/body-key";
import { createPostgresMemberBodyRepository } from "@/features/try-on/repositories/postgres-member-body-repository";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { limitOf } from "@/features/credits/pricing";
import { memberTier } from "@/features/credits/member-room";
import { fullMessage } from "@/features/credits/server/room-check";
import { createPostgresKeptBodies, type KeptBody } from "@/features/try-on/repositories/postgres-kept-bodies-repository";
import { limitsFor } from "@/features/try-on/services/try-on-service";

// Saves the body the member applied on Model (ADR 0077) to their own workspace. The workspace comes
// from the verified session only; the default body is saved as null.
export type SaveMemberBodyResult = { readonly ok: true } | { readonly ok: false; readonly reason: "sign-in-required" | "invalid" | "failed" };

export async function saveMemberBody(input: unknown): Promise<SaveMemberBodyResult> {
  const body = readBody(input);
  if (!body) return { ok: false, reason: "invalid" };
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, reason: "sign-in-required" };
  try {
    const held = holdBody(body);
    await createPostgresMemberBodyRepository(runPostgresTransaction, session.context.workspaceId)
      .save(bodyId(held) === DEFAULT_BODY_ID ? null : held);
    return { ok: true };
  } catch (error) {
    console.warn("Body could not be saved:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false, reason: "failed" };
  }
}

// Bodies kept by name (ADR 0103): Pro keeps five, others one (TIER_LIMITS.bodies). Saving under a name
// already kept replaces its sizes and needs no room.
export type KeptBodiesResult =
  | { readonly ok: true; readonly bodies: readonly KeptBody[]; readonly max: number | null }
  | { readonly ok: false; readonly reason: "sign-in-required" | "invalid" | "failed"; readonly message?: string };

async function keptBodiesOf(workspaceId: string, unlimited: boolean): Promise<KeptBodiesResult> {
  const [bodies, tier] = await Promise.all([
    createPostgresKeptBodies(runPostgresTransaction, workspaceId).list(),
    runPostgresTransaction((transaction) => memberTier(transaction, workspaceId)),
  ]);
  return { ok: true, bodies, max: unlimited ? null : limitOf(tier, "bodies") };
}

export async function listKeptBodies(): Promise<KeptBodiesResult> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, reason: "sign-in-required" };
  try {
    return await keptBodiesOf(session.context.workspaceId, !limitsFor(session.viewer).charge);
  } catch (error) {
    console.warn("Kept bodies could not be read:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false, reason: "failed" };
  }
}

export async function keepBody(input: unknown): Promise<KeptBodiesResult> {
  const raw = (input ?? {}) as Record<string, unknown>;
  const name = typeof raw.name === "string" ? raw.name.trim().replace(/\s+/g, " ") : "";
  const body = readBody(raw.body);
  if (!body || name.length < 1 || name.length > 40) return { ok: false, reason: "invalid" };
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, reason: "sign-in-required" };
  try {
    const kept = createPostgresKeptBodies(runPostgresTransaction, session.context.workspaceId);
    if (!(await kept.has(name))) {
      const full = await fullMessage("bodies");
      if (full) return { ok: false, reason: "invalid", message: full };
    }
    await kept.keep(name, holdBody(body));
    return await keptBodiesOf(session.context.workspaceId, !limitsFor(session.viewer).charge);
  } catch (error) {
    console.warn("Body could not be kept:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false, reason: "failed" };
  }
}

export async function forgetKeptBody(id: unknown): Promise<KeptBodiesResult> {
  if (typeof id !== "string" || !/^body_[0-9a-f-]{36}$/.test(id)) return { ok: false, reason: "invalid" };
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, reason: "sign-in-required" };
  try {
    await createPostgresKeptBodies(runPostgresTransaction, session.context.workspaceId).forget(id);
    return await keptBodiesOf(session.context.workspaceId, !limitsFor(session.viewer).charge);
  } catch (error) {
    console.warn("Kept body could not be removed:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false, reason: "failed" };
  }
}
