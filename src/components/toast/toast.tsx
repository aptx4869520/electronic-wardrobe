"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { CheckIcon } from "@/components/icons/action-icons";
import styles from "@/components/toast/toast.module.css";

export interface ToastMessage {
  readonly text: string;
  readonly tone: "done" | "error";
  // A new id shows the same words again (the same action twice).
  readonly id: number;
}

// How long a message stays: long enough to read; a failure a little longer, since it asks for action.
const SHOW_FOR_MS = { done: 3200, error: 6000 } as const;
const noSubscribe = () => () => {};
const POP = { type: "spring", stiffness: 520, damping: 22, mass: 0.7 } as const;

// A short message that pops up at the bottom of the screen and goes by itself (owner, 2026-10-24):
// where the result of an action is easy to miss, such as a row that disappears once accepted. The live
// region stays in the page, so screen readers hear each message.
export function Toast({ message, onDone }: { readonly message: ToastMessage | null; readonly onDone: () => void }) {
  // The region goes into <body>, which exists only in the browser.
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onDone, SHOW_FOR_MS[message.tone]);
    return () => window.clearTimeout(timer);
  }, [message, onDone]);

  if (!inBrowser) return null;
  return createPortal(
    <div className={styles.region} aria-live="polite" role="status">
      <AnimatePresence>
        {message ? (
          <motion.div
            key={message.id}
            className={styles.toast}
            data-tone={message.tone}
            initial={{ opacity: 0, y: 16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: POP }}
            exit={{ opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.18 } }}
          >
            {message.tone === "done" ? <span className={styles.mark} aria-hidden="true"><CheckIcon /></span> : null}
            {message.text}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
