"use client";

import dynamic from "next/dynamic";
import { useId } from "react";
import Link from "next/link";
import { HangerIcon } from "@/components/icons/action-icons";
import { defaultBodySpec } from "@/features/try-on/body/body-key";
import type { BodySpec } from "@/features/try-on/body/body-model";
import { useBodyModel } from "@/features/try-on/components/use-body-model";
import styles from "@/features/try-on/components/try-on-view.module.css";
import { useMessages } from "@/i18n/client";

const BodyStage = dynamic(() => import("@/features/try-on/components/body-stage").then((module) => module.BodyStage), { ssr: false });

function SizedMannequin({ body, side }: { readonly body: BodySpec; readonly side: "front" | "back" }) {
  const t = useMessages().compose.tryOn;
  const { model, failed } = useBodyModel();
  if (!model) return <p className={styles.status} role="status">{failed ? t.mannequinFailed : t.loadingMannequin}</p>;
  return <div className={styles.mannequinFrame}><BodyStage model={model} body={body} side={side} settled /></div>;
}

// A display-only body: opening this view never asks for a new try-on or a garment preview.
// `cost` and `balance`: the points this look takes and the member has (ADR 0082), null when not charged.
export function TryOnIdle({ body, side = "front", remaining = null, limit = null, cost = null, balance = null, onStart, notice }: {
  readonly body?: BodySpec | null;
  readonly side?: "front" | "back";
  readonly remaining?: number | null;
  readonly limit?: number | null;
  readonly cost?: number | null;
  readonly balance?: number | null;
  readonly onStart?: () => void;
  readonly notice?: string;
}) {
  const t = useMessages().compose.tryOn;
  const tipId = useId();
  return (
    <div className={styles.idle}>
      <div className={styles.idleBody} role="img" aria-label={side === "back" ? t.idleBack : t.idleFront}>
        <SizedMannequin body={body ?? defaultBodySpec()} side={side} />
      </div>
      <div className={`${styles.status} ${styles.idleActions}`} aria-live="polite">
        {notice !== undefined ? <p className={styles.hint}>{notice}</p> : onStart && cost !== null && balance !== null && balance < cost ? (
          <p className={styles.oneLine}>
            {t.needs(cost, balance)}<Link href="/plans" className={styles.pointsLink}>{t.getPoints}</Link>
          </p>
        ) : onStart ? (remaining === null || remaining > 0 ? (
          <>
            {/* An icon only: its name and how long it takes float above it when pointed at (owner, 2026-12-12). */}
            <button type="button" className={styles.tryOn} onClick={onStart} aria-label={side === "back" ? t.tryBack : t.tryFront} aria-describedby={tipId}>
              <HangerIcon />
              <span className={styles.tryOnTip} aria-hidden="true">
                <strong>{side === "back" ? t.tryBack : t.tryFront}</strong>
                <span id={tipId}>
                  {cost !== null && balance !== null
                    ? t.takesPoints(cost, balance)
                    : remaining === null ? t.takesMinute : t.takesLeft(remaining, limit)}
                </span>
              </span>
            </button>
          </>
        ) : <p className={styles.oneLine}>{t.usedUp(limit)}</p>) : null}
      </div>
    </div>
  );
}
