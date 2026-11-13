"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { estimate, ProgressMeter, useTicker } from "@/components/progress/progress-meter";
import { advanceTouchUp, discardTouchUp, keepTouchUp, startTouchUp, type TouchUpResult } from "@/features/media/actions/touch-up";
import styles from "@/features/garments/components/closet.module.css";

const POLL_MS = 3000;
// Masking, painting and cutting out again take about this long together.
const EXPECTED_MS = 40_000;

const MESSAGES: Partial<Record<TouchUpResult["status"], string>> = {
  failed: "The touch-up did not work this time. The photo is unchanged.",
  "not-found": "This photo could not be found. Refresh the page and try again.",
  "limit-reached": "You have reached today's photo limit. Try again tomorrow.",
  "nothing-to-fix": "No hanger or clip marks found on this photo, so nothing was changed.",
  unavailable: "Touch-up is unavailable right now.",
};

const STEP_DETAIL = ["Finding the hanger and clips", "Painting out the hanger and clips", "Cutting the piece out again"];

export type TouchUpState =
  | { readonly kind: "idle"; readonly message?: string }
  | { readonly kind: "working"; readonly step: number; readonly steps: number; readonly since: number }
  | { readonly kind: "ready" | "saving"; readonly token: string; readonly beforeUrl: string; readonly afterUrl: string };

// AI touch-up of the photo on screen (ADR 0040). The record panel stays for the piece's details;
// the touch-up lives with the photo: its button under the photo, its progress and its
// before/after over it.
export function useTouchUp(garmentId: string, role: "front" | "back") {
  const router = useRouter();
  const [state, setState] = useState<TouchUpState>({ kind: "idle" });
  // The photo just kept, shown at once while the page refreshes its own copy.
  const [kept, setKept] = useState<{ readonly role: "front" | "back"; readonly url: string; readonly at: number } | null>(null);
  const run = useRef(0);
  const now = useTicker(state.kind === "working");
  // A note after a touch-up shows for a moment, then goes.
  const message = state.kind === "idle" ? state.message : undefined;
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setState({ kind: "idle" }), 2600);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => () => {
    run.current += 1;
  }, []);

  async function begin() {
    const current = ++run.current;
    setState({ kind: "working", step: 1, steps: 3, since: Date.now() });
    let result = await startTouchUp({ garmentId, role });
    let step = 1;
    while (current === run.current) {
      if (result.status === "ready") {
        setState({ kind: "ready", token: result.token, beforeUrl: result.beforeUrl, afterUrl: result.afterUrl });
        return;
      }
      if (result.status !== "working") {
        setState({ kind: "idle", message: MESSAGES[result.status] });
        return;
      }
      if (result.step !== step) {
        step = result.step;
        setState({ kind: "working", step, steps: result.steps, since: Date.now() });
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      if (current !== run.current) return;
      result = await advanceTouchUp(result.token);
    }
  }

  async function chooseTouchedUp() {
    if (state.kind !== "ready") return;
    setState({ ...state, kind: "saving" });
    const { ok, imageUrl } = await keepTouchUp(state.token);
    setState({ kind: "idle", message: ok ? "Touched-up photo in use." : "The touched-up photo could not be saved. Try again." });
    if (!ok) return;
    if (imageUrl) setKept({ role, url: imageUrl, at: Date.now() });
    router.refresh();
  }

  function keepOriginal() {
    if (state.kind !== "ready") return;
    void discardTouchUp(state.token);
    setState({ kind: "idle", message: "Original photo kept." });
  }

  const percent = state.kind === "working"
    ? ((state.step - 1 + estimate(0, 0.95, now - state.since, EXPECTED_MS / state.steps)) / state.steps) * 100
    : 0;

  return { state, begin, chooseTouchedUp, keepOriginal, percent, kept };
}

type TouchUp = ReturnType<typeof useTouchUp>;

// Over the photo: the two versions side by side once the touch-up is ready.
export function TouchUpStage({ touchUp }: { readonly touchUp: TouchUp }) {
  const { state } = touchUp;
  if (state.kind !== "ready" && state.kind !== "saving") return null;
  return (
    <div className={styles.touchUpCompare}>
      {([["Original", state.beforeUrl], ["Touched up", state.afterUrl]] as const).map(([label, src]) => (
        <figure key={label}>
          {/* Short-lived signed URLs of private images; not worth next/image's optimizer. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={`${label} photo`} />
          <figcaption>{label}</figcaption>
        </figure>
      ))}
    </div>
  );
}

// Under the piece, once Touch up is pressed: the progress, then the choice.
export function TouchUpActions({ touchUp }: { readonly touchUp: TouchUp }) {
  const { state, percent } = touchUp;
  if (state.kind === "working") {
    return (
      <div className={styles.touchUpProgress}>
        <ProgressMeter value={percent} detail={STEP_DETAIL[state.step - 1] ?? "Working"} compact />
      </div>
    );
  }
  if (state.kind === "ready" || state.kind === "saving") {
    return (
      <div className={styles.touchUpChoice}>
        <button type="button" className={styles.touchUpPrimary} disabled={state.kind === "saving"} onClick={touchUp.chooseTouchedUp}>
          {state.kind === "saving" ? "Saving…" : "Use touched-up"}
        </button>
        <button type="button" disabled={state.kind === "saving"} onClick={touchUp.keepOriginal}>Keep original</button>
      </div>
    );
  }
  return null;
}

// With the photo's view switch: the button that starts a touch-up, its note on hover.
export function TouchUpButton({ touchUp, role }: { readonly touchUp: TouchUp; readonly role: "front" | "back" }) {
  if (touchUp.state.kind === "working" || touchUp.state.kind === "ready" || touchUp.state.kind === "saving") return null;
  return (
    <button
      type="button"
      className={styles.touchUpButton}
      onClick={touchUp.begin}
      aria-describedby="touch-up-tip"
    >
      <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
        <path d="M8 1.5l1.4 4.1 4.1 1.4-4.1 1.4L8 12.5 6.6 8.4 2.5 7l4.1-1.4z" fill="currentColor" />
      </svg>
      Touch up
      <span className={styles.touchUpTip} id="touch-up-tip" role="tooltip">
        For a piece photographed on a hanger or held by clips: AI removes the hanger (its neck too) and the
        clips from the {role} photo and fills in only the fabric they covered, such as trousers hung by clips
        or a collar behind a hanger. You compare both before choosing.
      </span>
    </button>
  );
}

// A short note after a touch-up, under the photo.
export function TouchUpMessage({ touchUp }: { readonly touchUp: TouchUp }) {
  const { state } = touchUp;
  return state.kind === "idle" && state.message ? <p className={styles.touchUpMessage} role="status">{state.message}</p> : null;
}
