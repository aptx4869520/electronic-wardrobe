"use client";

import { useState } from "react";
import { LinkIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { formatInviteCode } from "@/features/friends/invite-code";
import { useMessages } from "@/i18n/client";
import styles from "@/features/friends/components/reset-friend-code.module.css";

// Settings → Account → Referral code (ADR 0110): the member's own code, and a sign-up link with it filled in.
export function MyReferralCode({ code }: { readonly code: string }) {
  const t = useMessages().people.profile.referral;
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);

  async function copy() {
    const link = `${window.location.origin}/login?ref=${code}`;
    const done = await navigator.clipboard.writeText(link).then(() => "yes" as const, () => "failed" as const);
    setCopied(done);
    window.setTimeout(() => setCopied(null), 2000);
  }

  return (
    <span className={styles.value}>
      <span className={styles.code}>{formatInviteCode(code)}</span>
      <button type="button" className={`${styles.reset} ${reveal.reveal}`} onClick={() => void copy()} aria-label={t.copy}>
        <span className={reveal.label} role="status">{copied === "yes" ? t.copied : copied === "failed" ? t.copyFailed : t.copy}</span>
        <LinkIcon />
      </button>
    </span>
  );
}
