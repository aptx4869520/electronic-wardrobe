import { type NextRequest, NextResponse } from "next/server";
import { AuthError } from "@/features/auth/auth-error";
import { getFirebaseAdminAuth } from "@/features/auth/firebase-admin";
import { AUTH_SESSION_COOKIE, AUTH_SESSION_MAX_AGE_SECONDS } from "@/features/auth/session-cookie";
import type { AuthErrorCode, AuthErrorResponse } from "@/features/auth/types";
import { getVerifiedFirebaseSession } from "@/features/auth/verified-session";
import { welcomeNewAccount } from "@/features/samples/server/welcome-new-account";

const MAX_ID_TOKEN_LENGTH = 12_000;
const RECENT_LOGIN_SECONDS = 5 * 60;

function noStoreJson(body: unknown, init?: ResponseInit) {
  const response = NextResponse.json(body, init);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function errorResponse(error: AuthErrorCode, status: number) {
  return noStoreJson({ error } satisfies AuthErrorResponse, { status });
}

function isSameOrigin(request: NextRequest) {
  return request.headers.get("origin") === request.nextUrl.origin;
}

export async function GET() {
  const session = await getVerifiedFirebaseSession();
  if (session.kind === "authenticated") {
    return noStoreJson({ viewer: session.viewer });
  }
  if (session.kind === "not-configured") return errorResponse("AUTH_NOT_CONFIGURED", 503);
  if (session.kind === "unavailable") return errorResponse("AUTH_UNAVAILABLE", 503);
  return noStoreJson({ viewer: null });
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return errorResponse("AUTH_INVALID_TOKEN", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return errorResponse("AUTH_INVALID_TOKEN", 400);
  }

  try {
    const body = await request.json() as { idToken?: unknown };
    if (typeof body.idToken !== "string" || !body.idToken || body.idToken.length > MAX_ID_TOKEN_LENGTH) {
      return errorResponse("AUTH_INVALID_TOKEN", 400);
    }

    const auth = getFirebaseAdminAuth();
    const token = await auth.verifyIdToken(body.idToken);
    if (!token.auth_time || Date.now() / 1000 - token.auth_time > RECENT_LOGIN_SECONDS) {
      return errorResponse("AUTH_RECENT_LOGIN_REQUIRED", 401);
    }

    const sessionCookie = await auth.createSessionCookie(body.idToken, {
      expiresIn: AUTH_SESSION_MAX_AGE_SECONDS * 1000,
    });
    // A first sign-in creates the account here, with its sample pieces, before the closet loads.
    await welcomeNewAccount({
      provider: "firebase",
      providerSubject: token.uid,
      displayName: typeof token.name === "string" ? token.name : null,
      avatarUrl: typeof token.picture === "string" ? token.picture : null,
    });
    const response = noStoreJson({ status: "success" });
    response.cookies.set(AUTH_SESSION_COOKIE, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: AUTH_SESSION_MAX_AGE_SECONDS,
      priority: "high",
    });
    return response;
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "AUTH_NOT_CONFIGURED") return errorResponse(error.code, 503);
    }
    const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
    // A rejected token has an auth/ code; anything else means the server setup is broken.
    if (!code.startsWith("auth/")) {
      console.error("Firebase session exchange failed:", code || (error as Error)?.name, (error as Error)?.message);
      return errorResponse("AUTH_UNAVAILABLE", 503);
    }
    return errorResponse("AUTH_INVALID_TOKEN", 401);
  }
}

export async function DELETE(request: NextRequest) {
  if (!isSameOrigin(request)) return errorResponse("AUTH_INVALID_TOKEN", 403);
  const response = noStoreJson({ status: "success" });
  response.cookies.set(AUTH_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    priority: "high",
  });
  return response;
}
