import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { LegalDocument } from "@/i18n/messages/parts/account";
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
  // The other language's page; left out where the page already follows the visitor's language.
  readonly translation?: LegalHref;
  readonly other: { readonly href: LegalHref; readonly label: string };
  readonly children: ReactNode;
}) {
  const words = WORDS[language];
  return (
    <article className={styles.page} lang={language === "zh" ? "zh-Hant-TW" : "en"}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h1>{title}</h1>
      <p className={styles.updated}>
        {words.updated}
        {translation ? <> · <Link href={translation} hrefLang={language === "zh" ? "en" : "zh-Hant-TW"}>{words.translation}</Link></> : null}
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

// Text from the dictionary (account.privacy / account.terms) with **bold**, [label](/path) and {contact}.
function LegalText({ text, language }: { readonly text: string; readonly language: Language }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\{contact\}|\[[^\]]+\]\([^)]+\))/);
  return (
    <>
      {parts.map((part, index) => {
        if (part === "{contact}") return <ContactLine key={index} language={language} />;
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={index}>{part.slice(2, -2)}</strong>;
        const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
        if (link) return <Link key={index} href={link[2]}>{link[1]}</Link>;
        return <Fragment key={index}>{part}</Fragment>;
      })}
    </>
  );
}

function LegalBlocks({ blocks, language }: { readonly blocks: LegalDocument["intro"]; readonly language: Language }) {
  return (
    <>
      {blocks.map((block, index) => typeof block === "string"
        ? <p key={index}><LegalText text={block} language={language} /></p>
        : <ul key={index}>{block.map((item, itemIndex) => <li key={itemIndex}><LegalText text={item} language={language} /></li>)}</ul>)}
    </>
  );
}

// The body of a legal page written in the dictionary: an introduction, then headed sections.
export function LegalSections({ document, language }: { readonly document: LegalDocument; readonly language: Language }) {
  return (
    <>
      <LegalBlocks blocks={document.intro} language={language} />
      {document.sections.map((section) => (
        <Fragment key={section.heading}>
          <h2>{section.heading}</h2>
          <LegalBlocks blocks={section.blocks} language={language} />
        </Fragment>
      ))}
    </>
  );
}
