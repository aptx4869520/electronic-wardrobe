"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { inviteCodeFrom } from "@/features/friends/invite-code";
import styles from "@/features/friends/components/friends-panel.module.css";

// Somewhere to paste a friend's invite (owner, 2026-10-24): it opens the invite to accept, as
// following the link would.
export function JoinByLink() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");

  function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = inviteCodeFrom(text);
    if (!code) {
      setMessage("That does not look like an invite link. Paste the whole link your friend sent.");
      return;
    }
    setMessage("");
    router.push(`/invite?code=${encodeURIComponent(code)}`);
  }

  return (
    <form className={styles.join} onSubmit={open}>
      <label htmlFor="friend-invite">Have a friend&rsquo;s invite?</label>
      <div className={styles.joinRow}>
        <input
          id="friend-invite"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Paste their invite link"
          autoComplete="off"
          spellCheck={false}
        />
        <button type="submit" disabled={!text.trim()}>Open</button>
      </div>
      {message ? <p className={styles.joinMessage} role="alert">{message}</p> : null}
    </form>
  );
}
