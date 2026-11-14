"use server";

import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { bodyId, DEFAULT_BODY_ID, holdBody, readBody } from "@/features/try-on/body/body-key";
import { createPostgresMemberBodyRepository } from "@/features/try-on/repositories/postgres-member-body-repository";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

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
