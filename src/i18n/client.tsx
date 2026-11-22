"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { htmlLang, type Locale } from "@/i18n/locales";
import { messagesFor, type Messages } from "@/i18n/messages";

// The page's language for client components (owner, 2026-11-23), given once by the root layout.
const LocaleContext = createContext<Locale>("zh-TW");

export function LocaleProvider({ locale, children }: { readonly locale: Locale; readonly children: ReactNode }) {
  // <html lang> is in the static shell; it follows the language here.
  useEffect(() => { document.documentElement.lang = htmlLang(locale); }, [locale]);
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export const useLocale = (): Locale => useContext(LocaleContext);
export const useMessages = (): Messages => messagesFor(useContext(LocaleContext));
