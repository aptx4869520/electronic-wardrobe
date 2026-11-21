import { NextResponse } from "next/server";
import type { AuthErrorCode, AuthErrorResponse } from "@/features/auth/types";
import { getVerifiedSession } from "@/features/auth/verified-session";

// Who is signed in, for the browser (the header and menus read it). Signing in and out now happen
// with Supabase Auth in the browser and /auth/callback (ADR 0094); this route only reports.
function noStoreJson(body: unknown, init?: ResponseInit) {
  const response = NextResponse.json(body, init);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function errorResponse(error: AuthErrorCode, status: number) {
  return noStoreJson({ error } satisfies AuthErrorResponse, { status });
}

export async function GET() {
  const session = await getVerifiedSession();
  if (session.kind === "authenticated") return noStoreJson({ viewer: session.viewer });
  if (session.kind === "not-configured") return errorResponse("AUTH_NOT_CONFIGURED", 503);
  if (session.kind === "unavailable") return errorResponse("AUTH_UNAVAILABLE", 503);
  return noStoreJson({ viewer: null });
}
