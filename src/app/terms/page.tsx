import type { Metadata } from "next";
import { Suspense } from "react";
import { LegalPage, LegalSections } from "@/features/legal/components/legal-page";
import { getLocale, getMessages } from "@/i18n/server";

export const metadata: Metadata = {
  title: "Terms of service — Ordrobe",
  description: "The rules for using Ordrobe, its points and plans.",
};

// The terms of service (proposal 0002). Points rules must match the Plans page (ADR 0082, 0084). Its words
// are in the dictionary (account.terms), in the member's language; /terms/zh stays as a fixed Chinese address.
async function TermsContent() {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);
  const document = messages.account.terms;
  const language = locale === "zh-TW" ? "zh" : "en";
  return (
    <LegalPage
      language={language}
      translation={language === "en" ? "/terms/zh" : undefined}
      eyebrow={document.eyebrow}
      title={document.title}
      other={{ href: "/privacy", label: document.otherLabel }}
    >
      <LegalSections document={document} language={language} />
    </LegalPage>
  );
}

// The language comes from the request, so the text is read inside Suspense (cacheComponents).
export default function TermsRoute() {
  return (
    <Suspense fallback={null}>
      <TermsContent />
    </Suspense>
  );
}
