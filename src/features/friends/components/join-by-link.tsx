"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { useReportBusy } from "@/components/page-loading/busy";
import { Spinner } from "@/components/page-loading/spinner";
import { AddFriendIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { inviteCodeFrom } from "@/features/friends/invite-code";
import styles from "@/features/friends/components/friends-panel.module.css";

// Typing a friend's code (owner, 2026-10-24): a short field sized for the code, since QR codes and
// links open the invite by themselves. A pasted link still works; the page just does not ask for one.
export function JoinByLink() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  // Opening the invite renders it on the server, which takes a moment: the button turns and the top bar runs.
  const [opening, startOpening] = useTransition();
  useReportBusy(opening);

  function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = inviteCodeFrom(text);
    if (!code) {
      setMessage("That does not look like a friend code. Codes have eight letters and numbers, like K7QM-2XPA.");
      return;
    }
    setMessage("");
    startOpening(() => router.push(`/invite?code=${encodeURIComponent(code)}`));
  }

  return (
    <form className={styles.join} onSubmit={open}>
      <label htmlFor="friend-invite">Have a friend&rsquo;s code?</label>
      <div className={styles.joinRow}>
        <input
          id="friend-invite"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="K7QM-2XPA"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
        />
        <button type="submit" className={reveal.reveal} disabled={!text.trim() || opening} aria-label="Add friend" aria-busy={opening}>
          <span className={reveal.label}>{opening ? "Finding…" : "Add friend"}</span>
          {opening ? <Spinner /> : <AddFriendIcon />}
        </button>
      </div>
      {message ? <p className={styles.joinMessage} role="alert">{message}</p> : null}
    </form>
  );
}
