"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useMessages } from "@/i18n/client";
import styles from "@/features/garments/components/size-tip.module.css";

// How to measure a size, in a small card floating above its field (2026-11-19): opened by pointing at
// the "i", focusing it, or tapping it; closed by leaving, Escape, or tapping elsewhere. The card moves
// in from the form's edge so it is never cut off.
// `buttonLabel` names the button when the card is about something else than measuring.
export function SizeTip({ label, buttonLabel, children }: { readonly label: string; readonly buttonLabel?: string; readonly children: ReactNode }) {
  const t = useMessages().closet.sizes;
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const wrap = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLSpanElement>(null);
  // How the button is being pressed: a tap toggles the card, a mouse click keeps it open (pointing
  // already opened it), and focus from a press does not count as keyboard focus.
  const pressing = useRef<string | null>(null);
  const id = useId();

  useLayoutEffect(() => {
    if (!open || !card.current) return;
    // Kept inside the form (or the page): on a phone a card past the screen's edge widens the page
    // itself, so the window's width cannot be trusted while it overflows.
    const bound = (wrap.current?.closest("form") ?? document.body).getBoundingClientRect();
    const box = card.current.getBoundingClientRect();
    const right = box.right - (bound.right - 16);
    const left = bound.left + 16 - box.left;
    setShift(right > 0 ? -right : left > 0 ? left : 0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const close = () => {
    setOpen(false);
    setShift(0);
  };

  return (
    <span
      ref={wrap}
      className={styles.wrap}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setOpen(true); }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse") close(); }}
    >
      <button
        type="button"
        className={styles.button}
        aria-label={buttonLabel ?? t.howToMeasure(label)}
        aria-describedby={id}
        aria-expanded={open}
        onPointerDown={(event) => { pressing.current = event.pointerType; }}
        onClick={(event) => {
          // Inside a field's label: open the card, not the field.
          event.preventDefault();
          const by = pressing.current;
          pressing.current = null;
          if (by === "mouse" || !open) setOpen(true);
          else close();
        }}
        onFocus={() => { if (!pressing.current) setOpen(true); }}
        onBlur={close}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) {
            event.preventDefault();
            event.stopPropagation();
            close();
          }
        }}
      >
        i
      </button>
      <span
        ref={card}
        id={id}
        role="tooltip"
        className={styles.card}
        data-open={open ? "" : undefined}
        style={shift ? { translate: `${shift}px 0` } : undefined}
      >
        <strong>{label}</strong>
        {children}
      </span>
    </span>
  );
}
