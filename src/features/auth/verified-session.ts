import { connection } from "next/server";
import type { AuthViewer, SignInMethod } from "@/features/auth/types";
import { createSupabaseServerAuthClient } from "@/lib/supabase-auth/server";

// The signed-in member as Supabase Auth's session cookies say (ADR 0094). getClaims() checks the
// token's signature against the project's public key (ES256) without calling Supabase, and refreshes
// an expired token when it can. The proxy keeps the cookies fresh between pages.

export type VerifiedSessionResult =
  | {
      readonly kind: "authenticated";
      readonly providerSubject: string;
      readonly viewer: AuthViewer;
    }
  | { readonly kind: "unauthenticated" }
  | { readonly kind: "not-configured" }
  | { readonly kind: "unavailable" };

interface SessionClaims {
  readonly sub?: unknown;
  readonly email?: unknown;
  readonly amr?: unknown;
  readonly app_metadata?: { readonly provider?: unknown; readonly providers?: unknown } | null;
  readonly user_metadata?: { readonly email_verified?: unknown } | null;
}

// The most recent way this session was signed in, by timestamp (the list's order is not promised).
function latestMethod(amr: unknown): unknown {
  if (!Array.isArray(amr)) return undefined;
  let latest: { method?: unknown; timestamp?: unknown } | undefined;
  for (const entry of amr as { method?: unknown; timestamp?: unknown }[]) {
    const time = typeof entry?.timestamp === "number" ? entry.timestamp : -1;
    const best = typeof latest?.timestamp === "number" ? latest.timestamp : -1;
    if (!latest || time > best) latest = entry;
  }
  return latest?.method;
}

// Every way into this account, as Supabase lists them: "email" (password or email link), "google",
// "github". `provider` alone is only the first one the account was made with.
function linkedProviders(appMetadata: SessionClaims["app_metadata"]): readonly string[] {
  const listed = appMetadata?.providers;
  const all = Array.isArray(listed) ? listed : [appMetadata?.provider];
  return [...new Set(all.filter((value): value is string => typeof value === "string" && value.length > 0))];
}

// How this session was signed in (Settings → Account) and whether the address is the member's own.
// A password or email-link session exists only after Supabase confirmed the address (confirmation is
// on); a Google or GitHub session carries what that provider said about the address.
export function describeSession(claims: SessionClaims): Pick<AuthViewer, "email" | "emailVerified" | "signInMethod" | "linkedMethods"> {
  const latest = latestMethod(claims.amr);
  const linked = linkedProviders(claims.app_metadata);
  // The session says only "oauth", not which; an account with one of the two must have used that one.
  // (Found 2026-11-22: an email account that later added GitHub came out as "other".)
  const oauthProviders = linked.filter((value): value is "google" | "github" => value === "google" || value === "github");
  let signInMethod: SignInMethod = "other";
  // Opening the link that confirms a new password account, or a password-reset link, counts as a
  // password sign-in (the member has one, so Settings offers to change it); every link sent to the
  // address proves the member owns it.
  if (latest === "password" || latest === "email/signup" || latest === "recovery") signInMethod = "password";
  else if (latest === "otp" || latest === "magiclink" || latest === "invite" || latest === "email_change") signInMethod = "email-link";
  else if (latest === "oauth" && oauthProviders.length === 1) signInMethod = oauthProviders[0];
  else if (latest === "oauth" && oauthProviders.length > 1) signInMethod = "google-or-github";
  // A Google or GitHub session: the provider's word, or an email identity on the same account (Supabase
  // keeps one only once its address was confirmed, and links providers only to confirmed addresses).
  const viaProvider = signInMethod === "google" || signInMethod === "github" || signInMethod === "google-or-github";
  const emailVerified = signInMethod === "password" || signInMethod === "email-link"
    || (viaProvider && (claims.user_metadata?.email_verified === true || linked.includes("email")));
  return { email: typeof claims.email === "string" ? claims.email : null, emailVerified, signInMethod, linkedMethods: linked };
}

export async function getVerifiedSession(): Promise<VerifiedSessionResult> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return { kind: "not-configured" };
  // Verification reads the clock (token expiry), so it must run per request, never in a prerender.
  await connection();
  try {
    const supabase = await createSupabaseServerAuthClient();
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims as SessionClaims | undefined;
    if (error || !claims || typeof claims.sub !== "string" || !claims.sub) return { kind: "unauthenticated" };
    return {
      kind: "authenticated",
      providerSubject: claims.sub,
      // Names and pictures come from the member's own profile, never from the token (ADR 0094).
      viewer: { uid: claims.sub, displayName: null, photoUrl: null, ...describeSession(claims) },
    };
  } catch (error) {
    console.error("Supabase session check unavailable:", (error as Error)?.name, (error as Error)?.message);
    return { kind: "unavailable" };
  }
}
