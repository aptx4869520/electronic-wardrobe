"use client";

import { useState, useTransition } from "react";
import { ResetIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { regenerateInviteCode } from "@/features/friends/actions/friends";
import { formatInviteCode } from "@/features/friends/invite-code";
import { useMessages } from "@/i18n/client";
import styles from "@/features/friends/components/reset-friend-code.module.css";

// Settings → Privacy → Friend code (2026-10-24): the code stays with the account; resetting it is
// for when it has been passed around further than the member wants, so it asks first.
export function ResetFriendCode({ code: initial }: { readonly code: string }) {
  const t = useMessages().people.friends.reset;
  const [code, setCode] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function reset() {
    if (!window.confirm(t.confirm)) return;
    startTransition(async () => {
      const result = await regenerateInviteCode();
      setFailed(!result.ok);
      if (result.ok) setCode(result.code);
    });
  }

  return (
    <span className={styles.value}>
      <span className={styles.code}>{formatInviteCode(code)}</span>
      <button type="button" className={`${styles.reset} ${reveal.reveal}`} onClick={reset} disabled={pending} aria-label={t.aria}>
        <span className={reveal.label}>{pending ? t.resetting : failed ? t.tryAgain : t.reset}</span>
        <ResetIcon />
      </button>
    </span>
  );
}
