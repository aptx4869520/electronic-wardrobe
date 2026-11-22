// The site's languages (owner, 2026-11-23): Traditional Chinese for most members, who are in Taiwan,
// and English. The choice lives in a cookie, so addresses stay the same in both.

export const LOCALES = ["zh-TW", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_COOKIE = "ordrobe-locale";
export const LOCALE_NAMES: Readonly<Record<Locale, string>> = { "zh-TW": "繁體中文", en: "English" };

export const isLocale = (value: unknown): value is Locale => typeof value === "string" && (LOCALES as readonly string[]).includes(value);

// Without a choice, the browser's languages decide: any Chinese first reads as Traditional Chinese
// (the members are in Taiwan), anything else as English.
export function pickLocale(cookie: string | undefined | null, acceptLanguage: string | undefined | null): Locale {
  if (isLocale(cookie)) return cookie;
  const first = (acceptLanguage ?? "").split(",").map((part) => part.split(";")[0].trim().toLowerCase()).find(Boolean) ?? "";
  if (!first) return "zh-TW";
  return first.startsWith("zh") ? "zh-TW" : "en";
}

// The value for <html lang>.
export const htmlLang = (locale: Locale) => (locale === "zh-TW" ? "zh-Hant-TW" : "en");
