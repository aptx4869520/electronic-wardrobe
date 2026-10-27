// Where signing in leads when nothing else is asked (owner, 2026-10-27): the closet, the site's main
// room, rather than the Overview's figures.
export const AFTER_SIGN_IN = "/closet";

export function getSafeReturnPath(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (
    !candidate
    || !candidate.startsWith("/")
    || candidate.startsWith("//")
    || candidate.includes("\\")
    || /%5c/i.test(candidate)
  ) {
    return AFTER_SIGN_IN;
  }

  try {
    const base = "https://electronic-wardrobe.invalid";
    const parsed = new URL(candidate, base);
    if (parsed.origin !== base) return AFTER_SIGN_IN;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return AFTER_SIGN_IN;
  }
}
