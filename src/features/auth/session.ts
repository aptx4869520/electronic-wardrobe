import { cookies } from "next/headers";
import type { DecodedIdToken } from "firebase-admin/auth";
import { AuthError } from "@/features/auth/auth-error";
import { getFirebaseAdminAuth } from "@/features/auth/firebase-admin";
import { resolveOwnerId } from "@/features/auth/services/owner-identity";
import { AUTH_SESSION_COOKIE } from "@/features/auth/session-cookie";
import type { AuthViewer } from "@/features/auth/types";

export type OwnerSessionResult =
  | { readonly kind: "authenticated"; readonly viewer: AuthViewer; readonly ownerId: string }
  | { readonly kind: "unauthenticated" }
  | { readonly kind: "not-configured" }
  | { readonly kind: "account-not-linked" }
  | { readonly kind: "unavailable" };

function toViewer(token: DecodedIdToken): AuthViewer {
  return {
    uid: token.uid,
    displayName: typeof token.name === "string" ? token.name : null,
    photoUrl: typeof token.picture === "string" ? token.picture : null,
  };
}

export async function getOwnerSession(): Promise<OwnerSessionResult> {
  const sessionCookie = (await cookies()).get(AUTH_SESSION_COOKIE)?.value;
  if (!sessionCookie) return { kind: "unauthenticated" };

  try {
    const token = await getFirebaseAdminAuth().verifySessionCookie(sessionCookie, true);
    const ownerId = resolveOwnerId(token.uid);
    return { kind: "authenticated", viewer: toViewer(token), ownerId };
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "AUTH_NOT_CONFIGURED") return { kind: "not-configured" };
      if (error.code === "AUTH_ACCOUNT_NOT_LINKED") return { kind: "account-not-linked" };
      return { kind: "unavailable" };
    }

    const code = typeof error === "object" && error && "code" in error
      ? String(error.code)
      : "";
    if (code.startsWith("auth/")) return { kind: "unauthenticated" };
    return { kind: "unavailable" };
  }
}
