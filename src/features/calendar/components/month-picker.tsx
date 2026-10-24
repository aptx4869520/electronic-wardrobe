"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import styles from "@/features/calendar/components/month-picker.module.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const POP = { type: "spring", stiffness: 520, damping: 19, mass: 0.7 } as const;

// The month's title as a button (owner, 2026-10-24): pressing it pops up a year with its twelve
// months, so a far month is two presses away instead of many arrow steps. Escape or a press
// outside closes it.
export function MonthPicker({ month, label, today }: { readonly month: string; readonly label: string; readonly today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(() => Number(month.slice(0, 4)));
  const root = useRef<HTMLDivElement>(null);
  const shown = month;
  const todayMonth = today.slice(0, 7);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function go(index: number) {
    setOpen(false);
    const next = `${year}-${String(index + 1).padStart(2, "0")}`;
    if (next !== shown) router.push(`/calendar?month=${next}`);
  }

  return (
    <div className={styles.picker} ref={root}>
      <h1 id="calendar-title">
        <button
          type="button"
          className={styles.title}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => {
            setYear(Number(month.slice(0, 4)));
            setOpen((value) => !value);
          }}
        >
          {label}
          <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true" className={styles.chevron}>
            <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </h1>
      <AnimatePresence>
        {open ? (
          <motion.div
            className={styles.panel}
            role="dialog"
            aria-label="Choose a month"
            initial={{ opacity: 0, scale: 0.94, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: POP }}
            exit={{ opacity: 0, scale: 0.97, y: -4, transition: { duration: 0.12 } }}
          >
            <div className={styles.year}>
              <button type="button" aria-label="Previous year" onClick={() => setYear((value) => value - 1)}>‹</button>
              <span aria-live="polite">{year}</span>
              <button type="button" aria-label="Next year" onClick={() => setYear((value) => value + 1)}>›</button>
            </div>
            <div className={styles.months}>
              {MONTHS.map((name, index) => {
                const value = `${year}-${String(index + 1).padStart(2, "0")}`;
                return (
                  <button
                    key={name}
                    type="button"
                    aria-current={value === shown ? "date" : undefined}
                    data-today={value === todayMonth || undefined}
                    onClick={() => go(index)}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
