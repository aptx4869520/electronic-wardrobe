"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { sendFriendRequest } from "@/features/friends/actions/friends";
import styles from "@/features/friends/components/invite-card.module.css";

const OUTCOMES: Record<string, string> = {
  sent: "Request sent. You will be friends once they accept.",
  accepted: "You are now friends.",
  "already-pending": "Your request is waiting for their answer.",
  "already-friends": "You are already friends.",
  "not-found": "This invite link no longer works.",
  self: "This is your own invite link.",
};

export function InviteCard({ userId, name }: { readonly userId: string; readonly name: string }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  return (
    <div className={styles.card}>
      <p className={styles.eyebrow}>Friend invite</p>
      <h1>{name} invited you to be friends.</h1>
      <p className={styles.body}>
        Friends can see each other&rsquo;s wardrobes. Each of you can stop sharing with the other at any time.
      </p>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primary}
          disabled={pending || Boolean(message)}
          onClick={() => startTransition(async () => {
            const result = await sendFriendRequest(userId);
            setMessage(result.ok ? OUTCOMES[result.outcome ?? "sent"] : "That did not work. Try again soon.");
          })}
        >
          Add {name} as a friend
        </button>
        <Link href="/profile">Go to your profile</Link>
      </div>
      <p className={styles.message} aria-live="polite">{message}</p>
    </div>
  );
}
