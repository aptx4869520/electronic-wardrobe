import type { Metadata } from "next";
import { Suspense } from "react";
import { LegalPage, LegalSections } from "@/features/legal/components/legal-page";
import { getLocale, getMessages } from "@/i18n/server";

export const metadata: Metadata = {
  title: "Privacy policy — Ordrobe",
  description: "What Ordrobe collects, why, who helps run it, and how to remove your data.",
};

// The privacy policy (proposal 0002, needed to publish the Google sign-in screen). Keep it true to the
// code: when a new outside service gets member data, add it to "Who else handles it". Its words are in
// the dictionary (account.privacy), in the member's language; /privacy/zh stays as a fixed Chinese address.
async function PrivacyContent() {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);
  const document = messages.account.privacy;
  const language = locale === "zh-TW" ? "zh" : "en";
  return (
    <LegalPage
      language={language}
      translation={language === "en" ? "/privacy/zh" : undefined}
      eyebrow={document.eyebrow}
      title={document.title}
      other={{ href: "/terms", label: document.otherLabel }}
    >
      <LegalSections document={document} language={language} />
    </LegalPage>
  );
}

// The language comes from the request, so the text is read inside Suspense (cacheComponents).
export default function PrivacyRoute() {
  return (
    <Suspense fallback={null}>
      <PrivacyContent />
    </Suspense>
  );
}
