import { cookies } from "next/headers";
import { connection } from "next/server";
import type { DecodedIdToken } from "firebase-admin/auth";
import { AuthError } from "@/features/auth/auth-error";
import { awaitsEmailVerification } from "@/features/auth/email-verification";
import { getFirebaseAdminAuth } from "@/features/auth/firebase-admin";
import { AUTH_SESSION_COOKIE } from "@/features/auth/session-cookie";
import type { AuthViewer, SignInMethod } from "@/features/auth/types";

const METHODS: Record<string, SignInMethod> = {
  "google.com": "google",
  "github.com": "github",
  password: "password",
  emailLink: "email-link",
};

export type VerifiedFirebaseSessionResult =
  | {
      readonly kind: "authenticated";
      readonly providerSubject: string;
      readonly viewer: AuthViewer;
    }
  | { readonly kind: "unauthenticated" }
  | { readonly kind: "not-configured" }
  | { readonly kind: "unavailable" };

function toViewer(token: DecodedIdToken): AuthViewer {
  return {
    uid: token.uid,
    displayName: typeof token.name === "string" ? token.name : null,
    photoUrl: typeof token.picture === "string" ? token.picture : null,
    email: typeof token.email === "string" ? token.email : null,
    emailVerified: token.email_verified === true,
    signInMethod: METHODS[token.firebase?.sign_in_provider ?? ""] ?? "other",
  };
}

export async function getVerifiedFirebaseSession(): Promise<VerifiedFirebaseSessionResult> {
  const sessionCookie = (await cookies()).get(AUTH_SESSION_COOKIE)?.value;
  if (!sessionCookie) return { kind: "unauthenticated" };
  // Verification reads the clock (token expiry), so it must run per request, never in a prerender.
  await connection();

  try {
    const token = await getFirebaseAdminAuth().verifySessionCookie(sessionCookie, true);
    // A session made before addresses had to be confirmed (2026-10-31) ends here: signing in again
    // asks for the link first.
    if (awaitsEmailVerification(token)) return { kind: "unauthenticated" };
    return {
      kind: "authenticated",
      providerSubject: token.uid,
      viewer: toViewer(token),
    };
  } catch (error) {
    if (error instanceof AuthError && error.code === "AUTH_NOT_CONFIGURED") {
      return { kind: "not-configured" };
    }

    const code = typeof error === "object" && error && "code" in error
      ? String(error.code)
      : "";
    if (code.startsWith("auth/")) return { kind: "unauthenticated" };
    // Not a bad cookie: the Admin SDK itself failed (for example a malformed service-account key).
    // Log the error type and message only; they never contain the key or the cookie.
    console.error("Firebase session verification unavailable:", code || (error as Error)?.name, (error as Error)?.message);
    return { kind: "unavailable" };
  }
}
