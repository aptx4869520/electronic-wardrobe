"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { MorphSelect, type MorphSelectOption } from "@/components/morph-select/morph-select";
import { useMessages } from "@/i18n/client";
import styles from "@/features/garments/components/own-choice-select.module.css";

const OWN = "__own";

export interface OwnChoiceSelectProps {
  // The value now: one of the choices, the member's own words, or null.
  readonly value: string | null;
  readonly onChange: (next: string | null) => void;
  readonly choices: readonly MorphSelectOption[];
  // What is kept for what the member wrote (a listed choice when it names one), or null to drop it.
  readonly normalize: (text: string) => string | null;
  readonly maxLength: number;
  readonly ownPlaceholder: string;
  readonly ownLabel: string;
  readonly disabled?: boolean;
  readonly tone?: "light" | "dark";
  // Classes for the closed box, so it matches the fields around it.
  readonly className?: string;
  readonly ariaLabel?: string;
}

// A list of the usual choices with "Your own…" at the end (owner, 2026-10-24; Style, Brand and
// Color). Writing opens a small field under the box: Enter or leaving it keeps the words, Escape
// drops them. Words that name a listed choice become that choice.
export function OwnChoiceSelect({
  value, onChange, choices, normalize, maxLength, ownPlaceholder, ownLabel, disabled, tone = "light", className, ariaLabel,
}: OwnChoiceSelectProps) {
  const t = useMessages().closet.choice;
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const own = value !== null && !choices.some((choice) => choice.value === value) ? value : null;

  const options = [
    { value: "", label: "—" },
    ...choices,
    ...(own ? [{ value: own, label: own }] : []),
    { value: OWN, label: own ? t.editOwn(own) : t.ownEllipsis(ownLabel) },
  ];

  function finish(keep: boolean) {
    setWriting(false);
    if (!keep) return;
    const next = normalize(draft);
    if (next !== null && next !== value) onChange(next);
  }

  return (
    <div className={styles.ownChoice}>
      <MorphSelect
        className={className}
        tone={tone}
        ariaLabel={ariaLabel}
        value={value ?? ""}
        placeholder={value ?? "—"}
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
            maxLength={maxLength}
            placeholder={ownPlaceholder}
            aria-label={ownLabel}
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
