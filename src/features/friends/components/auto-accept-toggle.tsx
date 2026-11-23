"use client";

import { useState, useTransition } from "react";
import { setFriendCodeAutoAccept } from "@/features/friends/actions/friends";
import { useMessages } from "@/i18n/client";
import styles from "@/features/friends/components/auto-accept-toggle.module.css";

// Settings → Privacy (owner, 2026-10-24): whether anyone who types the member's friend code becomes a
// friend without being asked. Off by default, since a code that spreads would then let strangers in.
export function AutoAcceptToggle({ on: initial }: { readonly on: boolean }) {
  const t = useMessages().people.friends.autoAccept;
  const [on, setOn] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const next = !on;
    setOn(next);
    startTransition(async () => {
      const result = await setFriendCodeAutoAccept(next);
      setFailed(!result.ok);
      if (!result.ok) setOn(!next);
    });
  }

  return (
    <span className={styles.value}>
      {failed ? <span className={styles.failed} role="alert">{t.notSaved}</span> : null}
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={t.aria}
        className={styles.switch}
        disabled={pending}
        onClick={toggle}
      >
        <span className={styles.knob} aria-hidden="true" />
      </button>
    </span>
  );
}
