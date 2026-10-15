import { type NextRequest, NextResponse } from "next/server";
import { AUTH_SESSION_COOKIE } from "@/features/auth/session-cookie";

export function proxy(request: NextRequest) {
  if (request.cookies.has(AUTH_SESSION_COOKIE)) return NextResponse.next();

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);
  loginUrl.searchParams.set("reason", "session");
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/profile", "/closet/new"],
};
