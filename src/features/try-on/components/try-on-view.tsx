"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { advanceTryOn, peekTryOn, redoTryOn, startTryOn, type TryOnActionResult } from "@/features/try-on/actions/try-on";
import type { BodySpec } from "@/features/try-on/body/body-model";
import { HangerIcon, ResetIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import styles from "@/features/try-on/components/try-on-view.module.css";
import { estimate, ProgressMeter, useTicker } from "@/components/progress/progress-meter";

const POLL_MS = 3000;
// A whole try-on takes about a minute; each step's share of it is estimated between updates.
const EXPECTED_MS = 60_000;

const MESSAGES: Partial<Record<TryOnActionResult["status"], string>> = {
  "quota-exceeded": "You have used today's new try-ons. Looks you already tried still open.",
  "site-closed": "Today's try-ons for everyone are used up · back tomorrow. Looks you already tried still open.",
  "nothing-to-wear": "Pick clothing or shoes with a photo to try on. Bags and accessories are added to a dressed look.",
  "sign-in-required": "Sign in to try on your own clothes.",
  unavailable: "Try-on is unavailable right now.",
  failed: "This try-on did not work.",
  "front-first": "Dress the front first · the back is matched to it",
};

// The member's look worn by the display mannequin (ADR 0026). Starting it reuses a kept picture or
// begins a new one; the view then asks the server to move it on until the picture is ready. Give it
// a `key` per look so a new look starts from a clean state. With `onRequest`, opening the view only
// shows what exists; a new picture starts when the member presses the button.
export function TryOnView({ garmentIds, onRequest = false, side = "front", body = null }: {
  readonly garmentIds: readonly string[];
  readonly onRequest?: boolean;
  // The back view is its own picture (ADR 0041).
  readonly side?: "front" | "back";
  // The body the sliders set (ADR 0054), null for the mannequin's own: each body is its own picture.
  readonly body?: BodySpec | null;
}) {
  // The latest answer and when its step began, so the bar can move while the server works.
  // `dressing` is true once a new picture is being made; only then is there progress to show.
  // Looking up a picture that already exists takes a moment and shows nothing.
  const [tracked, setTracked] = useState<{
    readonly result: TryOnActionResult | null;
    readonly since: number;
    readonly dressing: boolean;
  }>(() => ({ result: null, since: Date.now(), dressing: !onRequest }));
  const { result, since: stepSince } = tracked;
  const key = garmentIds.join(",");
  const run = useRef(0);
  const working = result?.status === "processing" || (result === null && tracked.dressing);
  const now = useTicker(working);

  const [confirmingRedo, setConfirmingRedo] = useState(false);

  const begin = useCallback(async (mode: "peek" | "start" | "redo") => {
    const current = ++run.current;
    let step = -1;
    let since = Date.now();
    const ask = mode === "peek" ? peekTryOn : mode === "redo" ? redoTryOn : startTryOn;
    let next = await ask(key.split(","), side, body);
    while (current === run.current) {
      if (next.status === "processing" && next.step !== step) {
        step = next.step;
        since = Date.now();
      }
      setTracked({ result: next, since, dressing: next.status === "processing" });
      if (next.status !== "processing") return;
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      if (current !== run.current) return;
      next = await advanceTryOn(next.id);
    }
  }, [key, side, body]);

  useEffect(() => {
    void begin(onRequest ? "peek" : "start");
    // A newer look (or leaving the view) stops this one's polling; the server keeps its progress.
    return () => {
      run.current += 1;
    };
  }, [begin, onRequest]);

  if (result?.status === "ready") {
    const redo = () => {
      setConfirmingRedo(false);
      setTracked({ result: null, since: Date.now(), dressing: true });
      void begin("redo");
    };
    return (
      <figure className={styles.picture}>
        <Image
          src={result.imageUrl}
          alt={side === "back" ? "The display mannequin wearing this look, seen from behind" : "The display mannequin wearing this look"}
          width={768}
          height={1024}
          sizes="(max-width: 760px) 84vw, 50vw"
          unoptimized
        />
        {/* A picture that came out wrong can be made again; it costs a new try-on, so it asks first. */}
        <div className={styles.redo}>
          {confirmingRedo ? (
            <>
              <span>{side === "front" ? "Make a new picture? The back is made again too." : "Make a new picture?"}</span>
              <button type="button" className={styles.redoYes} onClick={redo}>Try on again</button>
              <button type="button" onClick={() => setConfirmingRedo(false)}>Keep</button>
            </>
          ) : (
            <button type="button" className={reveal.reveal} onClick={() => setConfirmingRedo(true)}>
              <span className={reveal.label}>Try on again</span><ResetIcon />
            </button>
          )}
        </div>
      </figure>
    );
  }

  const progress = result?.status === "processing"
    ? `Dressing the mannequin, step ${result.step + 1} of ${result.steps}. About a minute in all.`
    : result === null ? "Starting the try-on" : MESSAGES[result.status];
  const percent = result?.status === "processing"
    ? ((result.step + estimate(0, 0.95, now - stepSince, EXPECTED_MS / result.steps)) / result.steps) * 100
    : estimate(0, 4, now - stepSince, 1500);

  if (result?.status === "not-started") {
    return (
      // The button leads; the wait (and what is left today) sits under it, small, on every device.
      <div className={styles.status} aria-live="polite">
        {result.remaining === null || result.remaining > 0 ? (
          <>
            <button
              type="button"
              className={styles.tryOn}
              onClick={() => {
                setTracked({ result: null, since: Date.now(), dressing: true });
                void begin("start");
              }}
            >
              {side === "back" ? "Try on the back" : "Try it on"} <HangerIcon />
            </button>
            <p className={`${styles.oneLine} ${styles.hint}`}>
              {result.remaining === null
                ? "Takes about a minute"
                : `Takes about a minute · ${result.remaining} of ${result.limit} left today`}
            </p>
          </>
        ) : (
          <p className={styles.oneLine}>{`Today's ${result.limit} try-ons are used · back tomorrow`}</p>
        )}
      </div>
    );
  }

  // Still looking up whether this look has a picture: nothing to say yet.
  if (result === null && !tracked.dressing) return <div className={styles.status} aria-busy="true" />;

  if (working) {
    return (
      <div className={styles.status}>
        <ProgressMeter value={percent} detail={progress ?? ""} />
      </div>
    );
  }

  return (
    <div className={styles.status} aria-live="polite">
      <p>{progress}</p>
      {result?.status === "failed" ? (
        <button
          type="button"
          onClick={() => {
            setTracked({ result: null, since: Date.now(), dressing: true });
            void begin("start");
          }}
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}
