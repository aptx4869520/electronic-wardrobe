import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

// Refreshes the Supabase session cookies on the way in (ADR 0094), so server components, which
// cannot write cookies, see a current session. getClaims() verifies the token locally and refreshes
// it when it has expired. Returns the response carrying any new cookies, and who is signed in.
export async function refreshSupabaseSession(request: NextRequest): Promise<{ response: NextResponse; userId: string | null }> {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { response, userId: null };
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  try {
    const { data } = await supabase.auth.getClaims();
    const sub = data?.claims?.sub;
    return { response, userId: typeof sub === "string" && sub ? sub : null };
  } catch {
    return { response, userId: null };
  }
}

// A redirect to a same-site path that keeps the cookies the refresh just set (or cleared). A proxy
// redirect must be absolute, and it is built from the Host the browser sent, so the browser stays on
// the host its cookies belong to (in development the server's own URL may say "localhost" while the
// page was opened as 127.0.0.1).
export function redirectKeepingCookies(request: NextRequest, from: NextResponse, path: string): NextResponse {
  const host = request.headers.get("host") ?? request.nextUrl.host;
  const redirect = NextResponse.redirect(new URL(path, `${request.nextUrl.protocol}//${host}`), 307);
  redirect.headers.set("Cache-Control", "no-store");
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}
