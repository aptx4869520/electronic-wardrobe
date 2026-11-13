"use client";

import dynamic from "next/dynamic";
import { HangerIcon } from "@/components/icons/action-icons";
import { defaultBodySpec } from "@/features/try-on/body/body-key";
import type { BodySpec } from "@/features/try-on/body/body-model";
import { useBodyModel } from "@/features/try-on/components/use-body-model";
import styles from "@/features/try-on/components/try-on-view.module.css";

import reveal from "@/components/reveal-label/reveal-label.module.css";

const BodyStage = dynamic(() => import("@/features/try-on/components/body-stage").then((module) => module.BodyStage), { ssr: false });

function SizedMannequin({ body, side }: { readonly body: BodySpec; readonly side: "front" | "back" }) {
  const { model, failed } = useBodyModel();
  if (!model) return <p className={styles.status} role="status">{failed ? "The mannequin could not be loaded." : "Loading the mannequin…"}</p>;
  return <div className={styles.mannequinFrame}><BodyStage model={model} body={body} side={side} settled /></div>;
}

// A display-only body: opening this view never asks for a new try-on or a garment preview.
export function TryOnIdle({ body, side = "front", remaining = null, limit = null, onStart, notice }: {
  readonly body?: BodySpec | null;
  readonly side?: "front" | "back";
  readonly remaining?: number | null;
  readonly limit?: number | null;
  readonly onStart?: () => void;
  readonly notice?: string;
}) {
  return (
    <div className={styles.idle}>
      <div className={styles.idleBody} role="img" aria-label={side === "back" ? "The mannequin at your sizes, seen from behind" : "The mannequin at your sizes"}>
        <SizedMannequin body={body ?? defaultBodySpec()} side={side} />
      </div>
      <div className={`${styles.status} ${styles.idleActions}`} aria-live="polite">
        {notice !== undefined ? <p className={styles.hint}>{notice}</p> : onStart ? (remaining === null || remaining > 0 ? (
          <>
            <button type="button" className={`${styles.tryOn} ${reveal.reveal}`} onClick={onStart}>
              <span className={reveal.label}>{side === "back" ? "Try on the back" : "Try it on"}</span><HangerIcon />
            </button>
            <p className={`${styles.oneLine} ${styles.hint}`}>
              {remaining === null ? "Takes about a minute" : `Takes about a minute · ${remaining} of ${limit} left today`}
            </p>
          </>
        ) : <p className={styles.oneLine}>{`Today's ${limit} try-ons are used · back tomorrow`}</p>) : null}
      </div>
    </div>
  );
}
