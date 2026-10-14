import { AuthError } from "@/features/auth/auth-error";
import { resolveOwnerId } from "@/features/auth/services/owner-identity";
import { getVerifiedFirebaseSession } from "@/features/auth/verified-session";
import type { AuthViewer } from "@/features/auth/types";

export type OwnerSessionResult =
  | { readonly kind: "authenticated"; readonly viewer: AuthViewer; readonly ownerId: string }
  | { readonly kind: "unauthenticated" }
  | { readonly kind: "not-configured" }
  | { readonly kind: "account-not-linked" }
  | { readonly kind: "unavailable" };

export async function getOwnerSession(): Promise<OwnerSessionResult> {
  const session = await getVerifiedFirebaseSession();
  if (session.kind !== "authenticated") return session;

  try {
    const ownerId = resolveOwnerId(session.providerSubject);
    return { kind: "authenticated", viewer: session.viewer, ownerId };
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "AUTH_NOT_CONFIGURED") return { kind: "not-configured" };
      if (error.code === "AUTH_ACCOUNT_NOT_LINKED") return { kind: "account-not-linked" };
      return { kind: "unavailable" };
    }

    return { kind: "unavailable" };
  }
}
