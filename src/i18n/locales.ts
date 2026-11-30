// The site's languages (owner, 2026-11-23): Traditional Chinese for most members, who are in Taiwan,
// and English. The choice lives in a cookie, so addresses stay the same in both.

export const LOCALES = ["zh-TW", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_COOKIE = "ordrobe-locale";
export const LOCALE_NAMES: Readonly<Record<Locale, string>> = { "zh-TW": "繁體中文", en: "English" };

export const isLocale = (value: unknown): value is Locale => typeof value === "string" && (LOCALES as readonly string[]).includes(value);

// Without a choice, the browser's first language decides: any Chinese reads as Traditional Chinese
// (the members are in Taiwan), anything else as English, and English when the browser says nothing
// (owner, 2026-11-30: "依瀏覽器語言，判斷不出來用英文"). Settings → Language keeps a choice in the cookie.
export const DEFAULT_LOCALE: Locale = "en";

export function pickLocale(cookie: string | undefined | null, acceptLanguage?: string | null): Locale {
  if (isLocale(cookie)) return cookie;
  const first = (acceptLanguage ?? "").split(",").map((part) => part.split(";")[0].trim().toLowerCase()).find(Boolean) ?? "";
  return first.startsWith("zh") ? "zh-TW" : DEFAULT_LOCALE;
}

// The value for <html lang>.
export const htmlLang = (locale: Locale) => (locale === "zh-TW" ? "zh-Hant-TW" : "en");
