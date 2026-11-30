import "server-only";
import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, pickLocale, type Locale } from "@/i18n/locales";
import { messagesFor, type Messages } from "@/i18n/messages";

// The visitor's language on the server: their choice (cookie), else their browser's, else English. It
// reads the request, so it is called inside a Suspense boundary (cacheComponents).
export async function getLocale(): Promise<Locale> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  return pickLocale(cookieStore.get(LOCALE_COOKIE)?.value, headerStore.get("accept-language"));
}

export async function getMessages(): Promise<Messages> {
  return messagesFor(await getLocale());
}
