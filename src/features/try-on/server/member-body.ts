import "server-only";

import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import type { BodySpec } from "@/features/try-on/body/body-model";
import { createPostgresMemberBodyRepository } from "@/features/try-on/repositories/postgres-member-body-repository";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// The body the member last applied (ADR 0077), or null for the default mannequin. A failed read
// (the column not yet migrated, the database briefly away) shows the default rather than an error.
export async function readMemberBody(context: Pick<AuthorizedPersonalWorkspaceContext, "workspaceId">): Promise<BodySpec | null> {
  try {
    return await createPostgresMemberBodyRepository(runPostgresTransaction, context.workspaceId).read();
  } catch (error) {
    console.warn("Saved body could not be read:", (error as Error)?.name, (error as Error)?.message);
    return null;
  }
}
