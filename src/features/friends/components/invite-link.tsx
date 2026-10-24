"use client";

import { AnimatePresence } from "motion/react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CheckIcon, CopyIcon, QrIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { InviteQr } from "@/features/friends/components/invite-qr";
import { JoinByLink } from "@/features/friends/components/join-by-link";
import { formatInviteCode } from "@/features/friends/invite-code";
import styles from "@/features/friends/components/invite-link.module.css";

const noSubscribe = () => () => {};
const COPIED_FOR_MS = 1600;

// Adding friends, last on /friends (owner, 2026-10-24): the member's friend code, which stays with the
// account, large enough to read out; copying puts just the code on the clipboard, and the QR code
// carries the link for scanning; then a field for a friend's code. Resetting the code lives in Settings → Privacy, since it is needed only when it has spread.
export function InviteLink({ inviteCode }: { readonly inviteCode: string }) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [message, setMessage] = useState("");
  // The site's address is known only in the browser.
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const link = `${origin}/invite?code=${inviteCode}`;

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(formatInviteCode(inviteCode));
      setCopied(true);
      setMessage("Code copied. Send it to a friend.");
    } catch {
      setMessage("Copying did not work here. Select the code and copy it.");
    }
  }

  return (
    <section className={styles.invite} aria-labelledby="invite-heading">
      <h2 id="invite-heading">Add a friend</h2>
      <div className={styles.codeRow}>
        <div className={styles.codeBlock}>
          <span className={styles.codeLabel}>Your friend code</span>
          <span className={styles.code}>{formatInviteCode(inviteCode)}</span>
        </div>
        <div className={styles.actions}>
          <button type="button" className={`${styles.action} ${reveal.reveal}`} onClick={copy} aria-label="Copy friend code">
            <span className={reveal.label}>{copied ? "Copied" : "Copy code"}</span>
            {copied ? <CheckIcon /> : <CopyIcon />}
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
        </div>
      </div>
      <p className={styles.note}>Friends type your code on their own Friends page, or scan your QR code. You become friends when you accept.</p>
      <p className={styles.message} aria-live="polite">{message}</p>
      <AnimatePresence>
        {showQr && origin ? <InviteQr key={link} link={link} onClose={() => setShowQr(false)} /> : null}
      </AnimatePresence>
      <JoinByLink />
    </section>
  );
}
