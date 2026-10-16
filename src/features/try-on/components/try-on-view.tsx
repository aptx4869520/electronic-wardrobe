"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { advanceTryOn, peekTryOn, startTryOn, type TryOnActionResult } from "@/features/try-on/actions/try-on";
import styles from "@/features/try-on/components/try-on-view.module.css";

const POLL_MS = 3000;

const MESSAGES: Partial<Record<TryOnActionResult["status"], string>> = {
  "quota-exceeded": "You have used today's 3 new try-ons. Looks you already tried still open.",
  "nothing-to-wear": "Pick clothing or shoes with a photo to try on. Bags are not worn in the picture.",
  "sign-in-required": "Sign in to try on your own clothes.",
  unavailable: "Try-on is unavailable right now.",
  failed: "This try-on did not work.",
};

// The member's look worn by the display mannequin (ADR 0026). Starting it reuses a kept picture or
// begins a new one; the view then asks the server to move it on until the picture is ready. Give it
// a `key` per look so a new look starts from a clean state. With `onRequest`, opening the view only
// shows what exists; a new picture starts when the member presses the button.
export function TryOnView({ garmentIds, onRequest = false }: {
  readonly garmentIds: readonly string[];
  readonly onRequest?: boolean;
}) {
  const [result, setResult] = useState<TryOnActionResult | null>(null);
  const key = garmentIds.join(",");
  const run = useRef(0);

  const begin = useCallback(async (peek: boolean) => {
    const current = ++run.current;
    let next = await (peek ? peekTryOn : startTryOn)(key.split(","));
    while (current === run.current) {
      setResult(next);
      if (next.status !== "processing") return;
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      if (current !== run.current) return;
      next = await advanceTryOn(next.id);
    }
  }, [key]);

  useEffect(() => {
    void begin(onRequest);
    // A newer look (or leaving the view) stops this one's polling; the server keeps its progress.
    return () => {
      run.current += 1;
    };
  }, [begin, onRequest]);

  if (result?.status === "ready") {
    return (
      <figure className={styles.picture}>
        <Image
          src={result.imageUrl}
          alt="The display mannequin wearing this look"
          width={768}
          height={1024}
          sizes="(max-width: 760px) 84vw, 50vw"
          unoptimized
        />
      </figure>
    );
  }

  const progress = result?.status === "processing"
    ? `Dressing the mannequin… step ${result.step + 1} of ${result.steps}. This takes about a minute.`
    : result === null ? "Starting the try-on…" : MESSAGES[result.status];

  if (result?.status === "not-started") {
    return (
      <div className={styles.status} aria-live="polite">
        <p>
          {result.remaining > 0
            ? `This look has not been tried on yet. It takes about a minute (${result.remaining} of 3 new try-ons left today).`
            : "You have used today's 3 new try-ons. Come back tomorrow to dress this look."}
        </p>
        {result.remaining > 0 ? (
          <button
            type="button"
            onClick={() => {
              setResult(null);
              void begin(false);
            }}
          >
            Dress the mannequin
          </button>
        ) : null}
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
            setResult(null);
            void begin(false);
          }}
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}
