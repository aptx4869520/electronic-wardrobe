"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CheckIcon, CloseIcon } from "@/components/icons/action-icons";
import styles from "@/components/action-feedback/action-feedback.module.css";

// One answer for every button that does something in place (owner, 2026-11-22): a ring runs once
// round its edge, green with a tick when it worked, red with a cross when it did not, then the button
// is itself again.

export type Feedback = "idle" | "busy" | "ok" | "error";

// How long the tick or cross stays before the button returns to its own icon.
const HOLD_MS = 1200;

export function useActionFeedback(hold = HOLD_MS) {
  const [state, setState] = useState<Feedback>("idle");
  // Each answer gets a new key, so pressing again replays the ring.
  const [round, setRound] = useState(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const show = useCallback((ok: boolean) => {
    window.clearTimeout(timer.current);
    setState(ok ? "ok" : "error");
    setRound((value) => value + 1);
    timer.current = window.setTimeout(() => setState("idle"), hold);
  }, [hold]);

  // Runs `work` (true when it worked), showing busy and then the answer. A throw counts as a failure.
  const run = useCallback(async (work: () => Promise<boolean>) => {
    window.clearTimeout(timer.current);
    setState("busy");
    let ok = false;
    try {
      ok = await work();
    } catch {
      ok = false;
    }
    show(ok);
    return ok;
  }, [show]);

  return { state, round, run, show, busy: state === "busy" };
}

// The class a button needs for the ring to sit on its edge.
export const feedbackHost = styles.host;

// Inside the button: its own icon, or the tick or cross, and the ring. While the answer is on its way
// an arc already turns round the edge, so the press shows at once. `round` from the hook.
export function FeedbackIcon({ state, round, children }: { readonly state: Feedback; readonly round: number; readonly children: ReactNode }) {
  const answer = state === "ok" || state === "error" ? state : null;
  return (
    <>
      {answer ? (
        <span key={`mark-${round}`} className={styles.mark} data-answer={answer} aria-hidden="true">
          {answer === "ok" ? <CheckIcon /> : <CloseIcon />}
        </span>
      ) : children}
      {answer ? <span key={`ring-${round}`} className={styles.ring} data-answer={answer} aria-hidden="true" /> : null}
      {state === "busy" ? <span className={styles.spin} aria-hidden="true" /> : null}
    </>
  );
}
