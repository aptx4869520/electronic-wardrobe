"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { estimate, ProgressMeter, useTicker } from "@/components/progress/progress-meter";
import { advanceTouchUp, discardTouchUp, keepTouchUp, startTouchUp, type TouchUpResult } from "@/features/media/actions/touch-up";
import styles from "@/features/garments/components/closet.module.css";

const POLL_MS = 3000;
// Painting and cutting out again take about this long together.
const EXPECTED_MS = 30_000;

const MESSAGES: Partial<Record<TouchUpResult["status"], string>> = {
  failed: "The touch-up did not work this time. The photo is unchanged.",
  "not-found": "This photo could not be found. Refresh the page and try again.",
  "limit-reached": "You have reached today's photo limit. Try again tomorrow.",
  unavailable: "Touch-up is unavailable right now.",
};

type State =
  | { readonly kind: "idle"; readonly message?: string }
  | { readonly kind: "working"; readonly step: number; readonly steps: number; readonly since: number }
  | { readonly kind: "ready"; readonly token: string; readonly beforeUrl: string; readonly afterUrl: string }
  | { readonly kind: "saving"; readonly token: string; readonly beforeUrl: string; readonly afterUrl: string };

// AI touch-up of the photo on screen (ADR 0040): paints out hangers and clips, then shows the
// result beside the current photo; nothing changes until "Keep".
export function TouchUpControl({ garmentId, role }: { readonly garmentId: string; readonly role: "front" | "back" }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "idle" });
  const run = useRef(0);
  const now = useTicker(state.kind === "working");
  useEffect(() => () => {
    run.current += 1;
  }, []);

  async function begin() {
    const current = ++run.current;
    setState({ kind: "working", step: 1, steps: 2, since: Date.now() });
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

  async function keep(ready: Extract<State, { kind: "ready" }>) {
    setState({ ...ready, kind: "saving" });
    const { ok } = await keepTouchUp(ready.token);
    if (!ok) {
      setState({ kind: "idle", message: "The touch-up could not be kept. Try again." });
      return;
    }
    setState({ kind: "idle", message: "Touched-up photo kept." });
    router.refresh();
  }

  if (state.kind === "working") {
    const share = (state.step - 1 + estimate(0, 0.95, now - state.since, EXPECTED_MS / state.steps)) / state.steps;
    return (
      <div className={styles.touchUp}>
        <div className={styles.touchUpMeter}>
          <ProgressMeter
            value={share * 100}
            detail={state.step === 1 ? "Painting out the hanger and clips" : "Cutting the piece out again"}
          />
        </div>
      </div>
    );
  }

  if (state.kind === "ready" || state.kind === "saving") {
    return (
      <div className={styles.touchUp}>
        <div className={styles.touchUpCompare}>
          {([["Before", state.beforeUrl], ["After", state.afterUrl]] as const).map(([label, src]) => (
            <figure key={label}>
              {/* Short-lived signed URLs of private images; not worth next/image's optimizer. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`${label} the touch-up`} />
              <figcaption>{label}</figcaption>
            </figure>
          ))}
        </div>
        <div className={styles.detailActionRow}>
          <button type="button" className={styles.touchUpKeep} disabled={state.kind === "saving"} onClick={() => state.kind === "ready" && keep(state)}>
            {state.kind === "saving" ? "Keeping…" : "Keep"}
          </button>
          <button
            type="button"
            disabled={state.kind === "saving"}
            onClick={() => {
              void discardTouchUp(state.token);
              setState({ kind: "idle" });
            }}
          >
            Discard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.touchUp}>
      <button type="button" className={styles.touchUpButton} onClick={begin} aria-describedby={`touch-up-tip-${garmentId}`}>
        AI touch-up
        <span className={styles.touchUpTip} id={`touch-up-tip-${garmentId}`} role="tooltip">
          For a piece photographed on a hanger or held by clips: AI removes the hanger (its neck too),
          clips and pegs from the {role} photo and fills in the fabric they covered, such as trousers
          hung by clips or a collar behind a hanger. You compare before it replaces the photo.
        </span>
      </button>
      {state.message ? <p role="status">{state.message}</p> : null}
    </div>
  );
}
