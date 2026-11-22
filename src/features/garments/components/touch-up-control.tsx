"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { estimate, ProgressMeter, useTicker } from "@/components/progress/progress-meter";
import { advanceTouchUp, discardTouchUp, keepTouchUp, startTouchUp, type TouchUpResult } from "@/features/media/actions/touch-up";
import { POINT_COST } from "@/features/credits/pricing";
import { SHAPE_NOTE_MAX_LENGTH } from "@/features/media/shape-note";
import { SILHOUETTE_MIN_AGREEMENT } from "@/features/media/silhouette-threshold";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import styles from "@/features/garments/components/closet.module.css";

const POLL_MS = 3000;
// Masking, painting and cutting out again take about this long together.
const EXPECTED_MS = 40_000;

const MESSAGES: Partial<Record<TouchUpResult["status"], string>> = {
  failed: "The touch-up did not work this time. The photo is unchanged and your points were given back.",
  "not-found": "This photo could not be found. Refresh the page and try again.",
  "limit-reached": "You have reached today's photo limit. Try again tomorrow.",
  "nothing-to-fix": "No hanger or clip marks found on this photo, so nothing was changed. No points were used.",
  "points-short": "You need more points to touch up this photo. Get more on the Points & passes page.",
  unavailable: "Touch-up is unavailable right now.",
};

const STEP_DETAIL = ["Finding the hanger and clips", "Painting out the hanger and clips", "Cutting the piece out again"];
const PACKSHOT_DETAIL = ["Redrawing the packshot from your photo", "Cutting the packshot out"];
// A packshot and its cutout take about this long together.
const PACKSHOT_EXPECTED_MS = 45_000;

export type TouchUpState =
  | { readonly kind: "idle"; readonly message?: string }
  // A packshot redo first asks for an optional shape note (ADR 0075).
  | { readonly kind: "note" }
  | { readonly kind: "working"; readonly step: number; readonly steps: number; readonly since: number; readonly packshot: boolean }
  | {
    readonly kind: "ready" | "saving";
    readonly token: string;
    readonly beforeUrl: string;
    readonly afterUrl: string;
    readonly packshot: boolean;
    readonly agreement: number | null;
  };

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

  // `packshot`: the piece is redrawn as a packshot from its original, with `note` (ADR 0075).
  async function begin(packshot = false, note = "") {
    const current = ++run.current;
    setState({ kind: "working", step: 1, steps: packshot ? 2 : 3, since: Date.now(), packshot });
    let result = await startTouchUp({ garmentId, role, note: packshot ? note : undefined });
    let step = 1;
    while (current === run.current) {
      if (result.status === "ready") {
        setState({
          kind: "ready", token: result.token, beforeUrl: result.beforeUrl, afterUrl: result.afterUrl,
          packshot: result.mode === "packshot", agreement: result.agreement,
        });
        return;
      }
      if (result.status !== "working") {
        setState({ kind: "idle", message: MESSAGES[result.status] });
        return;
      }
      if (result.step !== step) {
        step = result.step;
        setState({ kind: "working", step, steps: result.steps, since: Date.now(), packshot });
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
    ? ((state.step - 1 + estimate(0, 0.95, now - state.since, (state.packshot ? PACKSHOT_EXPECTED_MS : EXPECTED_MS) / state.steps)) / state.steps) * 100
    : 0;

  const askNote = () => setState({ kind: "note" });
  const cancelNote = () => setState({ kind: "idle" });

  return { state, begin, askNote, cancelNote, chooseTouchedUp, keepOriginal, percent, kept };
}

type TouchUp = ReturnType<typeof useTouchUp>;

// Over the photo: the two versions side by side once the touch-up is ready.
export function TouchUpStage({ touchUp }: { readonly touchUp: TouchUp }) {
  const { state } = touchUp;
  // The shape note sits over the photo: the row under it is too short for a text box.
  if (state.kind === "note") return <ShapeNoteForm touchUp={touchUp} />;
  if (state.kind !== "ready" && state.kind !== "saving") return null;
  return (
    <div className={styles.touchUpCompare}>
      {([["Original", state.beforeUrl], [state.packshot ? "New packshot" : "Touched up", state.afterUrl]] as const).map(([label, src]) => (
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
        <ProgressMeter value={percent} detail={(state.packshot ? PACKSHOT_DETAIL : STEP_DETAIL)[state.step - 1] ?? "Working"} compact />
      </div>
    );
  }
  if (state.kind === "ready" || state.kind === "saving") {
    // The outline check (ADR 0074): a redrawn packshot that differs from the photo is flagged.
    const differs = state.packshot && state.agreement !== null && state.agreement < SILHOUETTE_MIN_AGREEMENT;
    return (
      <div className={styles.touchUpDecision}>
        {differs ? (
          <p className={styles.touchUpWarning} role="status">
            Its outline differs from your photo. Check the shape before using it, or add a shape note and try again.
          </p>
        ) : null}
        <div className={styles.touchUpChoice}>
          <button type="button" className={styles.touchUpPrimary} disabled={state.kind === "saving"} onClick={touchUp.chooseTouchedUp}>
            {state.kind === "saving" ? "Saving…" : state.packshot ? "Use new packshot" : "Use touched-up"}
          </button>
          <button type="button" disabled={state.kind === "saving"} onClick={touchUp.keepOriginal}>Keep original</button>
        </div>
      </div>
    );
  }
  return null;
}

// The optional shape note, then the redo (ADR 0075).
function ShapeNoteForm({ touchUp }: { readonly touchUp: TouchUp }) {
  const [note, setNote] = useState("");
  return (
    <form
      className={styles.touchUpNote}
      aria-label="Redo the packshot"
      onSubmit={(event) => {
        event.preventDefault();
        void touchUp.begin(true, note);
      }}
    >
      <label>
        <span>Shape note <small>Optional</small></span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={SHAPE_NOTE_MAX_LENGTH}
          rows={2}
          autoFocus
          placeholder="e.g. Asymmetric coat: a long panel of the same fabric hangs below one side of the hem to the knee."
        />
      </label>
      <div className={styles.touchUpChoice}>
        <button type="submit" className={styles.touchUpPrimary}>Redo packshot</button>
        <button type="button" onClick={touchUp.cancelNote}>Cancel</button>
      </div>
    </form>
  );
}

// With the photo's view switch: the button that starts a touch-up, its note on hover. With `redo`,
// the piece is redrawn as a packshot from its original photo, after an optional shape note.
export function TouchUpButton({ touchUp, role, redo = false }: { readonly touchUp: TouchUp; readonly role: "front" | "back"; readonly redo?: boolean }) {
  if (touchUp.state.kind !== "idle") return null;
  return (
    <button
      type="button"
      className={`${styles.touchUpButton} ${reveal.reveal}`}
      onClick={() => (redo ? touchUp.askNote() : void touchUp.begin())}
      aria-describedby="touch-up-tip"
    >
      <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
        <path d="M8 1.5l1.4 4.1 4.1 1.4-4.1 1.4L8 12.5 6.6 8.4 2.5 7l4.1-1.4z" fill="currentColor" />
      </svg>
      <span className={`${reveal.label} ${reveal.labelAfter}`}>Touch up</span>
      <span className={styles.touchUpTip} id="touch-up-tip" role="tooltip">
        {redo
          ? `AI redraws the packshot from your original ${role} photo. If a part went missing or changed, such as an asymmetric hem, describe it in a shape note so it is kept. You compare both before choosing. ${POINT_COST.touchUpPackshot} points.`
          : `For a piece photographed on a hanger or held by clips: AI removes the hanger (its neck too) and the clips from the ${role} photo and fills in only the fabric they covered, such as trousers hung by clips or a collar behind a hanger. You compare both before choosing. ${POINT_COST.touchUpRepair} point.`}
      </span>
    </button>
  );
}

// A short note after a touch-up, under the photo.
export function TouchUpMessage({ touchUp }: { readonly touchUp: TouchUp }) {
  const { state } = touchUp;
  return state.kind === "idle" && state.message ? <p className={styles.touchUpMessage} role="status">{state.message}</p> : null;
}
