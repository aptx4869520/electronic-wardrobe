"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import styles from "@/features/model-studio/components/tilt-frame.module.css";

// The look's picture tilts toward the pointer (or finger) by up to MAX degrees and its shadow
// slides the other way, so it reads as a card standing off the page (ADR 0042 addendum). The
// angles live in CSS variables set straight on the element, so moving re-renders nothing.
const MAX = 15;

export function TiltFrame({ children }: { readonly children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const pending = useRef(0);

  function tilt(x: number, y: number) {
    cancelAnimationFrame(pending.current);
    pending.current = requestAnimationFrame(() => {
      const element = frame.current;
      if (!element) return;
      element.style.setProperty("--tilt-x", `${(-y * MAX).toFixed(2)}deg`);
      element.style.setProperty("--tilt-y", `${(x * MAX).toFixed(2)}deg`);
      element.style.setProperty("--shadow-x", `${(-x * 18).toFixed(1)}px`);
      element.style.setProperty("--shadow-y", `${(24 - y * 10).toFixed(1)}px`);
    });
  }

  function onMove(event: PointerEvent<HTMLDivElement>) {
    // Only a picture tilts; a status message stays put.
    if (!event.currentTarget.querySelector("img")) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 2 - 1;
    const y = ((event.clientY - box.top) / box.height) * 2 - 1;
    event.currentTarget.dataset.tilting = "true";
    tilt(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
  }

  function onLeave(event: PointerEvent<HTMLDivElement>) {
    delete event.currentTarget.dataset.tilting;
    tilt(0, 0);
  }

  return (
    <div ref={frame} className={styles.frame} onPointerMove={onMove} onPointerLeave={onLeave} onPointerCancel={onLeave} onPointerUp={(event) => event.pointerType !== "mouse" && onLeave(event)}>
      <div className={styles.card}>{children}</div>
    </div>
  );
}
