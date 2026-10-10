export function getSafeReturnPath(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (
    !candidate
    || !candidate.startsWith("/")
    || candidate.startsWith("//")
    || candidate.includes("\\")
    || /%5c/i.test(candidate)
  ) {
    return "/profile";
  }

  try {
    const base = "https://electronic-wardrobe.invalid";
    const parsed = new URL(candidate, base);
    if (parsed.origin !== base) return "/profile";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/profile";
  }
}
