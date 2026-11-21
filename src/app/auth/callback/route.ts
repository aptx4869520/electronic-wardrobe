import { getSafeReturnPath } from "@/features/auth/safe-return-path";
import { welcomeNewAccount } from "@/features/samples/server/welcome-new-account";
import { providerProfileOf } from "@/lib/supabase-auth/admin";
import { createSupabaseServerAuthClient } from "@/lib/supabase-auth/server";

// Where Supabase Auth sends the member back (ADR 0094): after Google or GitHub, an email link, or the
// link that confirms a new address. The one-time code becomes the session cookies here (PKCE), and a
// first sign-in creates the account with its sample pieces before the closet loads (ADR 0044).
// Redirects are relative, so the browser stays on the host its cookies belong to.
const redirectTo = (path: string) =>
  new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });

// Sign-in could not finish (an expired link, or too long on Google's or GitHub's screens).
const SIGN_IN_RETRY = "/login?reason=sign-in-retry";
// The link was opened in another browser than the one that asked for it: Supabase has already
// confirmed the address, but the one-time code needs that browser's verifier. Signing in here works.
const LINK_ELSEWHERE = "/login?reason=link-elsewhere";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = getSafeReturnPath(url.searchParams.get("next") ?? undefined);
  const code = url.searchParams.get("code");
  if (url.searchParams.get("error") || url.searchParams.get("error_code") || !code) return redirectTo(SIGN_IN_RETRY);

  try {
    const supabase = await createSupabaseServerAuthClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return redirectTo(error.code === "pkce_code_verifier_not_found" ? LINK_ELSEWHERE : SIGN_IN_RETRY);
    const { data } = await supabase.auth.getClaims();
    const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    if (userId) {
      await welcomeNewAccount({
        provider: "supabase",
        providerSubject: userId,
        displayName: null,
        avatarUrl: null,
        loadProfile: () => providerProfileOf(userId),
      });
    }
    return redirectTo(next);
  } catch (error) {
    console.error("Sign-in callback failed:", (error as Error)?.name, (error as Error)?.message);
    return redirectTo(SIGN_IN_RETRY);
  }
}
