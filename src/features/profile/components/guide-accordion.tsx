"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useState, type ReactNode } from "react";
import styles from "@/features/profile/components/profile-guide.module.css";

export interface GuideEntry {
  readonly question: string;
  readonly answer: ReactNode;
}

export interface GuideGroup {
  readonly title: string;
  readonly entries: readonly GuideEntry[];
}

const EASE = [0.22, 1, 0.36, 1] as const;

// One question open at a time (owner, 2026-10-23): it lifts into a card while the others fade and
// blur a little behind it, still readable. Pressing it again, Escape, or anywhere outside closes it.
export function GuideAccordion({ groups }: { readonly groups: readonly GuideGroup[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const baseId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      // A press on another question is left to its click, which switches straight to it; closing
      // here first would move the rows before the press ends.
      const target = event.target as Element;
      if (!target.closest(`.${styles.open}`) && !target.closest(`.${styles.question}`)) setOpen(null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(null);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={styles.guide} data-focused={open ? true : undefined}>
      {groups.map((group, groupIndex) => (
        <section key={group.title} aria-label={group.title}>
          <h2>{group.title}</h2>
          {group.entries.map((entry, index) => {
            const key = `${groupIndex}-${index}`;
            const isOpen = open === key;
            const panelId = `${baseId}-${key}`;
            return (
              <motion.div
                key={entry.question}
                className={isOpen ? `${styles.item} ${styles.open}` : styles.item}
                animate={{ scale: isOpen ? 1.015 : 1 }}
                transition={{ duration: 0.32, ease: EASE }}
              >
                <button
                  type="button"
                  className={styles.question}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={(event) => {
                    setOpen(isOpen ? null : key);
                    // A pointer press should not leave the row focused (the keyboard keeps focus).
                    if (event.detail > 0) event.currentTarget.blur();
                  }}
                >
                  <span>{entry.question}</span>
                  <span className={styles.toggle} aria-hidden="true">+</span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen ? (
                    <motion.div
                      id={panelId}
                      role="region"
                      className={styles.answerClip}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: EASE }}
                    >
                      <div className={styles.answer}>{entry.answer}</div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
