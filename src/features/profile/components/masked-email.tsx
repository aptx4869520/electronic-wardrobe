"use client";

import { useState } from "react";
import { useMessages } from "@/i18n/client";
import { maskEmail } from "@/features/profile/masked-email";
import styles from "@/features/profile/components/masked-email.module.css";

function EyeMark({ open }: { readonly open: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z" />
      <circle cx="10" cy="10" r="2.4" />
      {open ? null : <path d="M3.5 16.5l13-13" />}
    </svg>
  );
}

// The sign-in address, half hidden, with an eye to show it in full (owner, 2026-11-22).
export function MaskedEmail({ email }: { readonly email: string }) {
  const t = useMessages().people.profile.maskedEmail;
  const [shown, setShown] = useState(false);
  return (
    <span className={styles.email}>
      <span className={styles.address}>{shown ? email : maskEmail(email)}</span>
      <button
        type="button"
        className={styles.toggle}
        aria-label={shown ? t.hide : t.show}
        aria-pressed={shown}
        onClick={() => setShown((value) => !value)}
      >
        <EyeMark open={shown} />
      </button>
    </span>
  );
}
