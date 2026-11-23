"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { FriendFace } from "@/features/friends/components/friend-face";
import { useMessages } from "@/i18n/client";
import styles from "@/features/friends/components/inbox-popup.module.css";
import type { InboxNotice } from "@/features/friends/inbox-notice";

// How long a notice stays unless the member closes it or follows it.
const SHOW_FOR_MS = 8000;
const noSubscribe = () => () => {};
const POP = { type: "spring", stiffness: 520, damping: 22, mass: 0.7 } as const;

// A friend notification that pops up under the header on any page (ADR 0093): who it is from, their
// pixel character's head and shoulders, and the way to the friends page.
export function InboxPopup({ notice, onDone }: { readonly notice: InboxNotice | null; readonly onDone: () => void }) {
  const t = useMessages().people.friends.popup;
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(onDone, SHOW_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [notice, onDone]);

  if (!inBrowser) return null;
  const item = notice?.item;
  return createPortal(
    <div className={styles.region} aria-live="polite" role="status">
      <AnimatePresence>
        {notice && item ? (
          <motion.div
            key={item.id}
            className={styles.popup}
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: POP }}
            exit={{ opacity: 0, y: -8, scale: 0.97, transition: { duration: 0.18 } }}
          >
            <FriendFace name={item.name} avatarUrl={item.avatarUrl} characterUrl={item.characterUrl} size="large" />
            <p className={styles.text}>
              <strong>{item.name}</strong> {item.kind === "request" ? t.request : t.suggestion}
              {notice.others > 0 ? <span className={styles.more}>{t.more(notice.others)}</span> : null}
            </p>
            <Link href="/friends" className={styles.view} onClick={onDone}>{t.view}</Link>
            <button type="button" className={styles.close} aria-label={t.close} onClick={onDone}>×</button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
