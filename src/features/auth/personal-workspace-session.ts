import "server-only";
import type { AuthViewer } from "@/features/auth/types";
import { getVerifiedSession } from "@/features/auth/verified-session";
import { providerProfileOf } from "@/lib/supabase-auth/admin";
import {
  type AuthorizedPersonalWorkspaceContext,
} from "@/features/auth/services/bootstrap-personal-workspace";
import { bootstrapPersonalWorkspacePostgres } from "@/features/auth/services/bootstrap-personal-workspace-postgres";
import {
  DatabaseDataIntegrityError,
  DatabaseNotConfiguredError,
} from "@/lib/server/database/errors";

export type PersonalWorkspaceSessionResult =
  | {
      readonly kind: "authenticated";
      readonly viewer: AuthViewer;
      readonly context: AuthorizedPersonalWorkspaceContext;
    }
  | { readonly kind: "unauthenticated" }
  | { readonly kind: "auth-not-configured" }
  | { readonly kind: "database-not-configured" }
  | { readonly kind: "data-integrity-error" }
  | { readonly kind: "unavailable" };

export async function getPersonalWorkspaceSession(): Promise<PersonalWorkspaceSessionResult> {
  const session = await getVerifiedSession();
  if (session.kind === "not-configured") return { kind: "auth-not-configured" };
  if (session.kind !== "authenticated") return session;

  try {
    const context = await bootstrapPersonalWorkspacePostgres({
      provider: "supabase",
      providerSubject: session.providerSubject,
      displayName: null,
      avatarUrl: null,
      // Only for a first visit: the name and picture Google or GitHub vouched for (ADR 0094).
      loadProfile: () => providerProfileOf(session.providerSubject),
    });
    return { kind: "authenticated", viewer: session.viewer, context };
  } catch (error) {
    if (error instanceof DatabaseNotConfiguredError) {
      return { kind: "database-not-configured" };
    }
    if (error instanceof DatabaseDataIntegrityError) {
      return { kind: "data-integrity-error" };
    }
    return { kind: "unavailable" };
  }
}
