import Link from "next/link";
import type { ReactNode } from "react";
import { contactEmail, LEGAL_UPDATED } from "@/features/legal/contact";
import styles from "./legal-page.module.css";

// The frame shared by the privacy policy and the terms: title, date, body, and a link to the other one.
export function LegalPage({ eyebrow, title, other, children }: {
  readonly eyebrow: string;
  readonly title: string;
  readonly other: { readonly href: "/privacy" | "/terms"; readonly label: string };
  readonly children: ReactNode;
}) {
  return (
    <article className={styles.page}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h1>{title}</h1>
      <p className={styles.updated}>Last updated {LEGAL_UPDATED}</p>
      {children}
      <p className={styles.related}>
        See also the <Link href={other.href}>{other.label}</Link>.
      </p>
    </article>
  );
}

// How to reach us: the configured address, or a plain fallback when none is set.
export function ContactLine() {
  const email = contactEmail();
  return email
    ? <>email <a href={`mailto:${email}`}>{email}</a></>
    : <>use the support email shown on Google&apos;s sign-in screen for this site</>;
}
