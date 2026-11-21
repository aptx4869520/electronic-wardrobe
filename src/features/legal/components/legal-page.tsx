import Link from "next/link";
import type { ReactNode } from "react";
import { contactEmail, LEGAL_UPDATED, LEGAL_UPDATED_ZH } from "@/features/legal/contact";
import styles from "./legal-page.module.css";

type Language = "en" | "zh";
type LegalHref = "/privacy" | "/terms" | "/privacy/zh" | "/terms/zh";

const WORDS = {
  en: { updated: `Last updated ${LEGAL_UPDATED}`, seeAlso: "See also the", translation: "中文版" },
  zh: { updated: `最後更新：${LEGAL_UPDATED_ZH}`, seeAlso: "另請參閱", translation: "English" },
} as const;

// The frame shared by the privacy policy and the terms, in English and Traditional Chinese: title,
// date, a link to the other language, the body, and a link to the other document.
export function LegalPage({ language = "en", eyebrow, title, translation, other, children }: {
  readonly language?: Language;
  readonly eyebrow: string;
  readonly title: string;
  readonly translation: LegalHref;
  readonly other: { readonly href: LegalHref; readonly label: string };
  readonly children: ReactNode;
}) {
  const words = WORDS[language];
  return (
    <article className={styles.page} lang={language === "zh" ? "zh-Hant-TW" : "en"}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h1>{title}</h1>
      <p className={styles.updated}>
        {words.updated} · <Link href={translation} hrefLang={language === "zh" ? "en" : "zh-Hant-TW"}>{words.translation}</Link>
      </p>
      {children}
      <p className={styles.related}>
        {words.seeAlso} <Link href={other.href}>{other.label}</Link>{language === "zh" ? "。" : "."}
      </p>
    </article>
  );
}

// How to reach us: the configured address, or a plain fallback when none is set.
export function ContactLine({ language = "en" }: { readonly language?: Language }) {
  const email = contactEmail();
  if (email) return <>{language === "zh" ? "請寫信到 " : "email "}<a href={`mailto:${email}`}>{email}</a></>;
  return language === "zh"
    ? <>請寫信到本網站在 Google 登入畫面上列出的支援信箱</>
    : <>use the support email shown on Google&apos;s sign-in screen for this site</>;
}
