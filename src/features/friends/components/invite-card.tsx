"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useReportBusy } from "@/components/page-loading/busy";
import { Spinner } from "@/components/page-loading/spinner";
import { AddFriendIcon, CheckIcon, ForwardIcon } from "@/components/icons/action-icons";
import { addFriendByInvite } from "@/features/friends/actions/friends";
import styles from "@/features/friends/components/invite-card.module.css";

// What happened, kept on screen: a request and a friendship look alike with only a tick.
const OUTCOMES: Record<string, string> = {
  sent: "Request sent. You will be friends once they accept.",
  accepted: "You are friends now.",
  "already-pending": "Your request is waiting for their answer.",
  "already-friends": "You are already friends.",
  "not-found": "This friend code no longer works.",
  self: "This is your own friend code.",
};

// A friend's invite (owner, 2026-10-24): who it is from stands out on its own, picture and name;
// the button says what it does without repeating the name. Before answering, the way out is "Not
// now"; once the request is on its way, the buttons give way to what happened and the way to Friends.
export function InviteCard({ code, pass, instant, name, avatarUrl }: {
  readonly code: string;
  readonly pass: string | null;
  // Adding makes you friends at once (a fresh QR code, or they allow it by code).
  readonly instant: boolean;
  readonly name: string;
  readonly avatarUrl: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState("");
  const [failed, setFailed] = useState(false);
  useReportBusy(pending);

  function add() {
    startTransition(async () => {
      const result = await addFriendByInvite(code, pass);
      setFailed(!result.ok);
      if (result.ok) setDone(OUTCOMES[result.outcome ?? "sent"]);
    });
  }

  return (
    <div className={styles.card}>
      <p className={styles.eyebrow}>Friend invite</p>
      <div className={styles.who}>
        {avatarUrl ? (
          <Image src={avatarUrl} alt="" width={64} height={64} className={styles.avatar} unoptimized />
        ) : (
          <span className={styles.avatar} aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
        )}
        <div>
          <h1 className={styles.name}>{name}</h1>
          <p className={styles.invited}>invited you to be friends</p>
        </div>
      </div>
      <p className={styles.body}>
        {instant ? "You become friends as soon as you add them. " : "They will be asked to accept. "}
        Friends can see each other&rsquo;s wardrobes. Each of you can stop sharing with the other at any time.
      </p>
      {done ? (
        <div className={styles.done} role="status">
          <span className={styles.doneText}>
            <span className={styles.doneMark} aria-hidden="true"><CheckIcon /></span>
            {done}
          </span>
          <Link href="/friends" className={styles.next}>
            Go to Friends
            <ForwardIcon />
          </Link>
        </div>
      ) : (
        <>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} disabled={pending} onClick={add}>
              {pending ? <Spinner /> : <AddFriendIcon />}
              {pending ? "Adding…" : "Add as friend"}
            </button>
            <Link href="/friends" className={styles.quiet}>Not now</Link>
          </div>
          {failed ? <p className={styles.message} role="alert">That did not work. Try again soon.</p> : null}
        </>
      )}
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
