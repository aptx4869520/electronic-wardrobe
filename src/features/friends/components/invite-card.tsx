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
        <Link href="/friends">Go to your friends</Link>
      </div>
      <p className={styles.message} aria-live="polite">{message}</p>
    </div>
  );
}

// /invite with a code nobody has (2026-10-24): said on the page, with the way back, rather than a
// bare "not found". Blocked people see this too, so a block does not show.
export function InviteMissing() {
  return (
    <div className={styles.card}>
      <p className={styles.eyebrow}>Friend code</p>
      <h1>No one has this code.</h1>
      <p className={styles.body}>
        Check the letters with your friend: codes look like K7QM-2XPA. A code stops working when its owner resets it.
      </p>
      <div className={styles.actions}>
        <Link href="/friends">Go to your friends</Link>
      </div>
    </div>
  );
}
