"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { MorphSelect } from "@/components/morph-select/morph-select";
import { GARMENT_STYLES, MAX_STYLE_LENGTH, normalizeStyle, STYLE_LABELS, styleLabel } from "@/features/garments/constants";
import styles from "@/features/garments/components/style-select.module.css";

const OWN = "__own";

interface StyleSelectProps {
  // The style now: a known key, the member's own word, or null.
  readonly value: string | null;
  readonly onChange: (next: string | null) => void;
  readonly disabled?: boolean;
  readonly tone?: "light" | "dark";
  // Classes for the closed box, so it matches the fields around it.
  readonly className?: string;
  readonly ariaLabel?: string;
}

// One style for a piece (owner, 2026-10-24): a list of the usual ones, and "Your own…" to write one.
// Writing opens a small field under the list's box; Enter or leaving it keeps the words, Escape drops
// them. Words that name a listed style ("minimal") become that style.
export function StyleSelect({ value, onChange, disabled, tone = "light", className, ariaLabel }: StyleSelectProps) {
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const own = value !== null && !(GARMENT_STYLES as readonly string[]).includes(value) ? value : null;

  const options = [
    { value: "", label: "—" },
    ...GARMENT_STYLES.map((style) => ({ value: style, label: STYLE_LABELS[style] })),
    ...(own ? [{ value: own, label: own }] : []),
    { value: OWN, label: own ? "Change your own…" : "Your own…" },
  ];

  function finish(keep: boolean) {
    setWriting(false);
    if (!keep) return;
    const next = normalizeStyle(draft);
    if (next !== null && next !== value) onChange(next);
  }

  return (
    <div className={styles.styleSelect}>
      <MorphSelect
        className={className}
        tone={tone}
        ariaLabel={ariaLabel}
        value={value ?? ""}
        placeholder={value ? styleLabel(value) : "—"}
        options={options}
        disabled={disabled}
        onChange={(next) => {
          if (next === OWN) {
            setDraft(own ?? "");
            setWriting(true);
            return;
          }
          onChange(next || null);
        }}
      />
      <AnimatePresence initial={false}>
        {writing ? (
          <motion.input
            key="own"
            className={styles.own}
            data-tone={tone}
            value={draft}
            maxLength={MAX_STYLE_LENGTH}
            placeholder="Your style, e.g. Y2K"
            aria-label="Your own style"
            autoFocus
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 520, damping: 19, mass: 0.7 } }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => finish(true)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                finish(true);
              }
              if (event.key === "Escape") {
                event.preventDefault();
                finish(false);
              }
            }}
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}
