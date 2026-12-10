import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { LocaleProvider } from "@/i18n/client";
import { messagesFor } from "@/i18n/messages";
import { getLocale } from "@/i18n/server";
import { THEME_SCRIPT } from "@/features/preferences/theme";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Ordrobe — Your wardrobe, composed",
  description: "A quiet digital archive for the clothes you own and the outfits you compose.",
};

// The site's language (owner, 2026-11-23) comes from the request (a cookie, else the browser), so the
// shell is read inside a Suspense boundary, as cacheComponents asks of request data.
async function LocaleRoot({ children }: { readonly children: ReactNode }) {
  const locale = await getLocale();
  return (
    <LocaleProvider locale={locale}>
      <AppShell skipLabel={messagesFor(locale).nav.skip}>{children}</AppShell>
    </LocaleProvider>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The theme script sets data-theme before React loads, so React is told the attribute may differ.
    <html lang="en" data-reveal-input="pointer" className={`${geistSans.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Suspense fallback={null}>
          <LocaleRoot>{children}</LocaleRoot>
        </Suspense>
      </body>
    </html>
  );
}
