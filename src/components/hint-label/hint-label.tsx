"use client";

import { useEffect, useId, useRef, useState } from "react";
import styles from "@/components/hint-label/hint-label.module.css";

// A setting's name with its explanation (owner, 2026-11-23): under the name on a wide screen; on a
// phone, where it would squeeze the row, behind an (i) that floats it in a small card instead.
export function HintLabel({ label, hint, className }: { readonly label: string; readonly hint: string; readonly className?: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, [open]);

  return (
    <span ref={root} className={`${styles.root} ${className ?? ""}`}>
      <span className={styles.name}>
        {label}
        <button type="button" className={styles.info} aria-expanded={open} aria-controls={id} aria-label={hint}
          onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
            <circle cx="8" cy="8" r="6.2" /><path d="M8 7.3v3.6M8 5.1v.1" />
          </svg>
        </button>
      </span>
      <small className={styles.hint}>{hint}</small>
      {open ? <span id={id} role="note" className={styles.float}>{hint}</span> : null}
    </span>
  );
}
