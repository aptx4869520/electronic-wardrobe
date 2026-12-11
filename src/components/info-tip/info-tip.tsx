"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useMessages } from "@/i18n/client";
import styles from "@/components/info-tip/info-tip.module.css";

// The card waits a moment, so a pointer passing over a title opens nothing, and stays a moment, so the
// pointer can cross the gap onto the card.
const OPEN_DELAY_MS = 120;
const CLOSE_DELAY_MS = 120;
const EDGE = 12;
const GAP = 8;

// A title with its explanation kept out of the page (owner, 2026-12-11): pointing at the title brings out
// a small "?" and floats the explanation in a card, as does focusing the "?" or tapping it, which a touch
// screen always shows; leaving, Escape, scrolling
// or tapping elsewhere closes it. The card is a popover, so nothing cuts it off.
// `shown` stands in for the title where it is more than words (a heading that folds its section).
// `required` marks the title of a required field. `buttonLabel` names the "?" for screen readers.
export function InfoTip({ title, shown, children, required = false, buttonLabel }: {
  readonly title: string;
  readonly shown?: ReactNode;
  readonly children: ReactNode;
  readonly required?: boolean;
  readonly buttonLabel?: string;
}) {
  const t = useMessages().infoTip;
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  // How the button is being pressed: a tap toggles the card, a mouse click keeps it open (pointing
  // already opened it), and focus from a press does not count as keyboard focus.
  const pressing = useRef<string | null>(null);
  const id = useId();

  const set = (next: boolean, delay = 0) => {
    window.clearTimeout(timer.current);
    if (delay) timer.current = window.setTimeout(() => setOpen(next), delay);
    else setOpen(next);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Above the "?", or under it when there is no room, and never past the window's edge.
  useLayoutEffect(() => {
    const box = card.current;
    if (!open || !box || !button.current) return;
    box.showPopover?.();
    const at = button.current.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = box;
    const left = Math.max(EDGE, Math.min(at.left - 14, document.documentElement.clientWidth - EDGE - width));
    const above = at.top - GAP - height;
    box.style.left = `${left}px`;
    box.style.top = `${above >= EDGE ? above : at.bottom + GAP}px`;
    return () => { if (box.isConnected) box.hidePopover?.(); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const away = (event: PointerEvent) => { if (!wrap.current?.contains(event.target as Node)) close(); };
    document.addEventListener("pointerdown", away);
    window.addEventListener("scroll", close, { capture: true, passive: true });
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", away);
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <span
      ref={wrap}
      className={styles.wrap}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") set(true, OPEN_DELAY_MS); }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse") set(false, CLOSE_DELAY_MS); }}
    >
      {shown ?? <span data-required-mark={required || undefined}>{title}</span>}
      <button
        ref={button}
        type="button"
        className={styles.button}
        aria-label={buttonLabel ?? t.about(title)}
        aria-expanded={open}
        aria-controls={id}
        onPointerDown={(event) => { pressing.current = event.pointerType; }}
        onClick={(event) => {
          // Inside a field's label or a fold's heading: open the card, not those.
          event.preventDefault();
          event.stopPropagation();
          const by = pressing.current;
          pressing.current = null;
          set(by === "mouse" || !open);
        }}
        onFocus={() => { if (!pressing.current) set(true); }}
        onBlur={() => set(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) {
            event.preventDefault();
            event.stopPropagation();
            set(false);
          }
        }}
      >
        <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
          <circle cx="6" cy="6" r="5.4" strokeWidth="0.9" /><path d="M4.6 4.8a1.4 1.4 0 1 1 2 1.3c-.4.2-.6.5-.6.9M6 8.7v.05" strokeWidth="1" strokeLinejoin="round" />
        </svg>
      </button>
      <span ref={card} id={id} role="tooltip" popover="manual" className={styles.card}>{children}</span>
    </span>
  );
}
