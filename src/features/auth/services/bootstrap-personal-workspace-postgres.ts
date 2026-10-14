import "server-only";
import {
  bootstrapPersonalWorkspace,
  type AuthorizedPersonalWorkspaceContext,
  type VerifiedIdentityProfile,
} from "@/features/auth/services/bootstrap-personal-workspace";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

export function bootstrapPersonalWorkspacePostgres(
  identity: VerifiedIdentityProfile,
): Promise<AuthorizedPersonalWorkspaceContext> {
  return bootstrapPersonalWorkspace(runPostgresTransaction, identity);
}
