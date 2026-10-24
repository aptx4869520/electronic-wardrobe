"use client";

import { AnimatePresence } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { CheckIcon, CopyIcon, NewSheetIcon, QrIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { regenerateInviteCode } from "@/features/friends/actions/friends";
import { InviteQr } from "@/features/friends/components/invite-qr";
import { JoinByLink } from "@/features/friends/components/join-by-link";
import styles from "@/features/friends/components/invite-link.module.css";

const noSubscribe = () => () => {};
const COPIED_FOR_MS = 1600;

// Adding friends, last on /friends (owner, 2026-10-24): the member's own link written out with a
// small copy button inside it, a QR code and a new link beside it, and a field for a friend's link.
// Making a new link never copies it on its own: it changes what friends already hold, so it asks first.
export function InviteLink({ inviteCode }: { readonly inviteCode: string }) {
  const [code, setCode] = useState(inviteCode);
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const linkText = useRef<HTMLSpanElement>(null);
  // The site's address is known only in the browser; the server writes the path alone.
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const link = `${origin}/invite?code=${code}`;

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setMessage("Copied. Send it to a friend.");
    } catch {
      // No clipboard access (some browsers, embedded views): select the link so ⌘C / Ctrl+C copies it.
      const text = linkText.current;
      if (text) window.getSelection()?.selectAllChildren(text);
      setMessage("Copying did not work here. The link is selected: press ⌘C or Ctrl+C.");
    }
  }

  function renew() {
    if (!window.confirm("Make a new link? The old link and its QR code stop working.")) return;
    startTransition(async () => {
      const result = await regenerateInviteCode();
      if (!result.ok) {
        setMessage("A new link could not be made. Try again.");
        return;
      }
      setCode(result.code);
      setCopied(false);
      setMessage("New link made. The old one no longer works.");
    });
  }

  return (
    <section className={styles.invite} aria-labelledby="invite-heading">
      <h2 id="invite-heading">Add a friend</h2>
      <p className={styles.note}>Send your link; you become friends when they accept.</p>
      <div className={styles.linkRow}>
        <button type="button" className={styles.link} onClick={copy} aria-label={`Copy invite link ${link}`}>
          <span ref={linkText} className={styles.linkText}>{link}</span>
          <span className={styles.copy} data-copied={copied || undefined} aria-hidden="true">
            {copied ? <CheckIcon /> : <CopyIcon />}
          </span>
        </button>
        <button
          type="button"
          className={`${styles.action} ${reveal.reveal}`}
          onClick={() => setShowQr((value) => !value)}
          aria-expanded={showQr}
          aria-label="Show QR code"
        >
          <span className={reveal.label}>QR code</span>
          <QrIcon />
        </button>
        <button
          type="button"
          className={`${styles.action} ${reveal.reveal}`}
          onClick={renew}
          disabled={pending}
          aria-label="New link (the old one stops working)"
        >
          <span className={reveal.label}>New link</span>
          <NewSheetIcon />
        </button>
      </div>
      <p className={styles.message} aria-live="polite">{message}</p>
      <AnimatePresence>
        {showQr && origin ? <InviteQr key={link} link={link} onClose={() => setShowQr(false)} /> : null}
      </AnimatePresence>
      <JoinByLink />
    </section>
  );
}
