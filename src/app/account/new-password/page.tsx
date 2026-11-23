import type { Metadata } from "next";
import { Suspense } from "react";
import { NewPasswordForm } from "@/features/auth/components/new-password-form";
import styles from "@/features/auth/components/login-panel.module.css";
import { getMessages } from "@/i18n/server";

export const metadata: Metadata = {
  title: "Choose a new password — Ordrobe",
  robots: { index: false },
};

// Where a password-reset link leads, through /auth/callback (ADR 0094).
async function NewPasswordPanel() {
  const t = (await getMessages()).account.newPassword;
  return (
    <section className={styles.panel} aria-labelledby="new-password-title">
      <div className={styles.copy}>
        <h1 id="new-password-title">{t.title}</h1>
        <NewPasswordForm />
      </div>
    </section>
  );
}

// The title is in the member's language, which comes from the request, so it is read inside Suspense.
export default function NewPasswordPage() {
  return (
    <Suspense fallback={null}>
      <NewPasswordPanel />
    </Suspense>
  );
}
