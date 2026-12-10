"use client";

import type { ReactNode } from "react";
import { useLocale, useMessages } from "@/i18n/client";
import styles from "@/features/try-on/components/saved-photos.module.css";

// The line under a kept photo or video: its day at the left, its actions at the right. Asked to delete
// it, the question takes the day's place, so the two never share the width (owner, 2026-12-10).
export function MediaMeta({ createdAt, note, question, confirming, busy, onDelete, onKeep, children }: {
  readonly createdAt: string;
  // A second fact after the day (a video's size).
  readonly note?: string;
  readonly question: string;
  readonly confirming: boolean;
  readonly busy: boolean;
  readonly onDelete: () => void;
  readonly onKeep: () => void;
  // The actions, as icons.
  readonly children: ReactNode;
}) {
  const t = useMessages().compose.savedPhotos;
  const locale = useLocale();
  if (confirming) {
    return (
      <div key="confirm" className={`${styles.meta} ${styles.confirm}`} role="group" aria-label={question}>
        <span className={styles.question}>{question}</span>
        <button type="button" disabled={busy} onClick={onKeep}>{t.keep}</button>
        <button type="button" className={styles.danger} disabled={busy} onClick={onDelete}>{t.delete}</button>
      </div>
    );
  }
  const day = new Intl.DateTimeFormat(locale === "zh-TW" ? "zh-TW" : "en-GB", { year: "numeric", month: locale === "zh-TW" ? "numeric" : "short", day: "numeric" });
  return (
    <div key="day" className={styles.meta}>
      <span className={styles.day}>
        <time dateTime={createdAt}>{day.format(new Date(createdAt))}</time>
        {note ? <small>{note}</small> : null}
      </span>
      <span className={styles.actions}>{children}</span>
    </div>
  );
}
