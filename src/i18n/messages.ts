import type { Locale } from "@/i18n/locales";
import { en, type Messages } from "@/i18n/messages/en";
import { zhTW } from "@/i18n/messages/zh-TW";

export type { Messages };

const MESSAGES: Readonly<Record<Locale, Messages>> = { "zh-TW": zhTW, en };
export const messagesFor = (locale: Locale): Messages => MESSAGES[locale];

// Dates in the page's language: "22 Nov" / "11月22日".
export function shortDayFormat(locale: Locale): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(locale === "zh-TW" ? "zh-TW" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}
