"use client";

import { bodyId } from "@/features/try-on/body/body-key";

import { useEffect, useState } from "react";
import { previewTryOn } from "@/features/try-on/actions/try-on";
import type { BodyModel, BodySpec } from "@/features/try-on/body/body-model";
import styles from "@/features/try-on/components/body-panel.module.css";
import { BodyStage } from "@/features/try-on/components/body-stage";

// Letting go of a slider, then a pause, asks the server for the look laid on the body.
const SETTLE_MS = 300;

// A body the sliders are setting (ADR 0054): the bare mannequin, drawn by the GPU while a slider moves,
// then the look laid flat on it (no shading; Apply makes the picture), in the same frame.
export function BodyPreview({ model, garmentIds, body, dragging, onMeasured, side = "front" }: {
  readonly model: BodyModel;
  readonly garmentIds: readonly string[];
  readonly body: BodySpec;
  readonly dragging: boolean;
  readonly side?: "front" | "back";
  readonly onMeasured: (measured: BodySpec) => void;
}) {
  const [laid, setLaid] = useState<{ readonly picture: string | null; readonly note: string | null; readonly for: string } | null>(null);
  const bodyKey = bodyId(body);

  useEffect(() => {
    if (dragging || side === "back") return;
    let live = true;
    const timer = setTimeout(async () => {
      const result = await previewTryOn([...garmentIds], body);
      if (!live) return;
      if (result.status === "preview") setLaid({ picture: result.picture, note: null, for: bodyKey });
      else if (result.status === "not-laid-on") {
        setLaid({ picture: null, note: "This look is dressed by the image models. Apply to see it on this body.", for: bodyKey });
      } else setLaid({ picture: null, note: "The look could not be laid on just now.", for: bodyKey });
    }, SETTLE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [garmentIds, body, bodyKey, dragging, side]);

  const current = side === "front" && laid?.for === bodyKey && !dragging ? laid : null;
  return (
    <figure className={styles.preview} aria-label={side === "back" ? "The mannequin at these sizes, seen from behind" : "The mannequin at these sizes"}>
      <div className={styles.frame}>
        <BodyStage model={model} body={body} side={side} settled={!dragging} onMeasured={onMeasured} className={styles.stage} />
        {current?.picture ? (
          // A data URL made on request; next/image would only pass it through.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current.picture} alt="This look laid on the mannequin at these sizes, not yet shaded" className={styles.laid} />
        ) : null}
      </div>
      <figcaption className={styles.previewNote} aria-live="polite">
        {side === "back" ? "Back view · Apply to use these sizes" : dragging ? "" : current ? (current.note ?? "A preview, not shaded · Apply to make the picture") : "Laying the look on…"}
      </figcaption>
    </figure>
  );
}
