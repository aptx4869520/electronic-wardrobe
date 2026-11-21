// The site's administrators (ADR 0097): ADMIN_EMAILS, comma-separated, kept in the environment rather
// than the code, like the no-charge list (TRY_ON_UNLIMITED_EMAILS). Only an address Supabase or the
// provider has confirmed counts, so signing up with someone else's address gives nothing.
export function isAdmin(
  viewer: { readonly email?: string | null; readonly emailVerified?: boolean } | null | undefined,
  environment: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  const email = viewer?.email?.trim().toLowerCase();
  if (!email || viewer?.emailVerified !== true) return false;
  return (environment.ADMIN_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(email);
}
