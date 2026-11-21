import type { NextRequest } from "next/server";
import { redirectKeepingCookies, refreshSupabaseSession } from "@/lib/supabase-auth/proxy-session";

// Pages that need a signed-in member before they render (the rest decide for themselves).
const SIGNED_IN_ONLY = ["/profile", "/closet/new"];

export async function proxy(request: NextRequest) {
  const { response, userId } = await refreshSupabaseSession(request);
  const { pathname, searchParams } = request.nextUrl;

  // Supabase sends a failed sign-in (for example an expired OAuth state) to the site's home page.
  if (pathname === "/" && (searchParams.has("error_code") || searchParams.has("error_description"))) {
    return redirectKeepingCookies(request, response, "/login?reason=sign-in-retry");
  }

  if (!userId && SIGNED_IN_ONLY.includes(pathname)) {
    return redirectKeepingCookies(request, response, `/login?${new URLSearchParams({ next: pathname, reason: "session" })}`);
  }
  return response;
}

export const config = {
  // Every page and API route, so the session stays fresh; never static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpe?g|gif|webp|avif|svg|ico|mp4|webm|glb|gltf|bin|woff2?|txt|xml)$).*)"],
};
