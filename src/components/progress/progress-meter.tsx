"use client";

import { useEffect, useState } from "react";
import styles from "@/components/progress/progress-meter.module.css";
import { useMessages } from "@/i18n/client";

// A quiet "Loading 42%" line with a hairline bar. What is happening right now (`detail`) is shown
// only while the pointer or keyboard focus is on it, and is always read out to screen readers.
// `compact`: narrower and centred, to sit under something it belongs to.
export function ProgressMeter({ value, detail, compact = false }: {
  readonly value: number;
  readonly detail: string;
  readonly compact?: boolean;
}) {
  const loadingWord = useMessages().common.loading;
  const percent = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      className={styles.meter}
      data-compact={compact}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${percent}%, ${detail}`}
      tabIndex={0}
    >
      <div className={styles.row} aria-hidden="true">
        <span>{loadingWord}</span>
        <span className={styles.percent}>{percent}%</span>
      </div>
      <div className={styles.track} aria-hidden="true">
        <div className={styles.fill} style={{ transform: `scaleX(${percent / 100})` }} />
      </div>
      <p className={styles.detail} aria-live="polite">{detail}</p>
    </div>
  );
}

// Where a stage that reports no progress of its own probably is: from `from` towards `to`, quickly
// at first and then ever slower, so a long wait never shows as finished. `expectedMs` is how long
// the stage usually takes; by then about 90 % of the way is covered.
export function estimate(from: number, to: number, elapsedMs: number, expectedMs: number): number {
  return from + (to - from) * (1 - Math.exp((-2.3 * elapsedMs) / expectedMs));
}

// The current time, refreshed while `active`, for estimates that move between updates.
export function useTicker(active: boolean, intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [active, intervalMs]);
  return now;
}
