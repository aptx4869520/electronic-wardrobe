"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useReportBusy } from "@/components/page-loading/busy";
import { Spinner } from "@/components/page-loading/spinner";
import { AddFriendIcon, CheckIcon, ForwardIcon } from "@/components/icons/action-icons";
import { addFriendByInvite } from "@/features/friends/actions/friends";
import { useMessages } from "@/i18n/client";
import styles from "@/features/friends/components/invite-card.module.css";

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
  const t = useMessages().people.friends.invite;
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState("");
  const [failed, setFailed] = useState(false);
  useReportBusy(pending);

  function add() {
    startTransition(async () => {
      const result = await addFriendByInvite(code, pass);
      setFailed(!result.ok);
      if (result.ok) setDone(t.outcomes[result.outcome ?? "sent"]);
    });
  }

  return (
    <div className={styles.card}>
      <p className={styles.eyebrow}>{t.eyebrow}</p>
      <div className={styles.who}>
        {avatarUrl ? (
          <Image src={avatarUrl} alt="" width={64} height={64} className={styles.avatar} unoptimized />
        ) : (
          <span className={styles.avatar} aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
        )}
        <div>
          <h1 className={styles.name}>{name}</h1>
          <p className={styles.invited}>{t.invitedYou}</p>
        </div>
      </div>
      <p className={styles.body}>
        {instant ? t.instant : t.asked}
        {t.body}
      </p>
      {done ? (
        <div className={styles.done} role="status">
          <span className={styles.doneText}>
            <span className={styles.doneMark} aria-hidden="true"><CheckIcon /></span>
            {done}
          </span>
          <Link href="/friends" className={styles.next}>
            {t.goTo}
            <ForwardIcon />
          </Link>
        </div>
      ) : (
        <>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} disabled={pending} onClick={add}>
              {pending ? <Spinner /> : <AddFriendIcon />}
              {pending ? t.adding : t.add}
            </button>
            <Link href="/friends" className={styles.quiet}>{t.notNow}</Link>
          </div>
          {failed ? <p className={styles.message} role="alert">{t.failed}</p> : null}
        </>
      )}
    </div>
  );
}

// /invite with a code nobody has (2026-10-24): said on the page, with the way back, rather than a
// bare "not found". Blocked people see this too, so a block does not show.
export function InviteMissing() {
  const t = useMessages().people.friends.invite;
  return (
    <div className={styles.card}>
      <p className={styles.eyebrow}>{t.missingEyebrow}</p>
      <h1>{t.missingTitle}</h1>
      <p className={styles.body}>
        {t.missingBody}
      </p>
      <div className={styles.actions}>
        <Link href="/friends">{t.missingBack}</Link>
      </div>
    </div>
  );
}
