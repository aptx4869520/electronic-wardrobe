"use client";

import { AnimatePresence } from "motion/react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CopyIcon, QrIcon } from "@/components/icons/action-icons";
import { FeedbackIcon, feedbackHost, useActionFeedback } from "@/components/action-feedback/action-feedback";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { createQrPass } from "@/features/friends/actions/friends";
import { InviteQr } from "@/features/friends/components/invite-qr";
import { JoinByLink } from "@/features/friends/components/join-by-link";
import { formatInviteCode } from "@/features/friends/invite-code";
import styles from "@/features/friends/components/invite-link.module.css";

const noSubscribe = () => () => {};
// A new pass is fetched this long before the one in the QR code stops making friends at once.
const RENEW_BEFORE_MS = 2 * 60 * 1000;

// Adding friends, last on /friends (owner, 2026-10-24): the member's friend code, which stays with the
// account, large enough to read out; copying puts just the code on the clipboard, and the QR code
// carries the link for scanning; then a field for a friend's code. Resetting the code lives in Settings → Privacy, since it is needed only when it has spread.
export function InviteLink({ inviteCode, autoAccept }: { readonly inviteCode: string; readonly autoAccept: boolean }) {
  const copied = useActionFeedback();
  const [showQr, setShowQr] = useState(false);
  const [message, setMessage] = useState("");
  // The site's address is known only in the browser.
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  // The QR code carries a pass that makes whoever scans it a friend at once (ADR 0023 addendum); it is
  // fetched when the code opens and renewed before it runs out. Without one the code still invites.
  const [qrPass, setQrPass] = useState<{ readonly pass: string; readonly expiresAt: number } | null>(null);
  const link = `${origin}/invite?code=${inviteCode}${qrPass ? `&pass=${qrPass.pass}` : ""}`;

  useEffect(() => {
    if (!showQr) return;
    let current = true;
    let timer: number | undefined;
    async function fetchPass() {
      const result = await createQrPass();
      if (!current) return;
      if (!result.ok) {
        setQrPass(null);
        return;
      }
      const expiresAt = Date.parse(result.expiresAt);
      setQrPass({ pass: result.pass, expiresAt });
      timer = window.setTimeout(fetchPass, Math.max(expiresAt - Date.now() - RENEW_BEFORE_MS, 30_000));
    }
    void fetchPass();
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [showQr]);

  const copy = () => copied.run(async () => {
    try {
      await navigator.clipboard.writeText(formatInviteCode(inviteCode));
      setMessage("Code copied. Send it to a friend.");
      return true;
    } catch {
      setMessage("Copying did not work here. Select the code and copy it.");
      return false;
    }
  });

  return (
    <section className={styles.invite} aria-labelledby="invite-heading">
      <h2 id="invite-heading">Add a friend</h2>
      <div className={styles.codeRow}>
        <div className={styles.codeBlock}>
          <span className={styles.codeLabel}>Your friend code</span>
          <span className={styles.code}>{formatInviteCode(inviteCode)}</span>
        </div>
        <div className={styles.actions}>
          <button type="button" className={`${styles.action} ${reveal.reveal} ${feedbackHost}`} onClick={copy} aria-label="Copy friend code">
            <span className={reveal.label}>{copied.state === "ok" ? "Copied" : "Copy code"}</span>
            <FeedbackIcon state={copied.state} round={copied.round}><CopyIcon /></FeedbackIcon>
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
      <p className={styles.note}>
        {autoAccept
          ? "Friends type your code on their own Friends page, or scan your QR code, and become friends right away."
          : "Friends type your code on their own Friends page and you accept, or scan your QR code and become friends right away."}
      </p>
      <p className={styles.message} aria-live="polite">{message}</p>
      <AnimatePresence>
        {showQr && origin ? <InviteQr link={link} instant={qrPass !== null} onClose={() => setShowQr(false)} /> : null}
      </AnimatePresence>
      <JoinByLink />
    </section>
  );
}
