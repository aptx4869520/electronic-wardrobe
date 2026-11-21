import type { Metadata } from "next";
import { NewPasswordForm } from "@/features/auth/components/new-password-form";
import styles from "@/features/auth/components/login-panel.module.css";

export const metadata: Metadata = {
  title: "Choose a new password — Electronic Wardrobe",
  robots: { index: false },
};

// Where a password-reset link leads, through /auth/callback (ADR 0094).
export default function NewPasswordPage() {
  return (
    <section className={styles.panel} aria-labelledby="new-password-title">
      <div className={styles.copy}>
        <h1 id="new-password-title">Choose a new password.</h1>
        <NewPasswordForm />
      </div>
    </section>
  );
}
