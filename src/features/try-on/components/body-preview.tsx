"use client";

import { useEffect, useRef, useState } from "react";
import { previewTryOn } from "@/features/try-on/actions/try-on";
import { shapeBody, type BodyModel, type BodySpec } from "@/features/try-on/body/body-model";
import { drawMesh } from "@/features/try-on/body/draw";
import { floorOf, FRAME_HEIGHT, FRAME_WIDTH, PX_PER_METRE, SOLE_Y } from "@/features/try-on/body/profile";
import styles from "@/features/try-on/components/body-panel.module.css";

// Half the try-on's size: quick enough to follow a slider.
const HALF = 0.5;
const WIDTH = FRAME_WIDTH * HALF;
const HEIGHT = FRAME_HEIGHT * HALF;
// Letting go of a slider, then a pause, asks the server for the look laid on the body.
const SETTLE_MS = 300;

// A body the sliders are setting (ADR 0054): the bare mannequin, drawn here while a slider moves, then
// the look laid flat on it (no shading; Apply makes the picture).
export function BodyPreview({ model, garmentIds, body, dragging, onMeasured }: {
  readonly model: BodyModel;
  readonly garmentIds: readonly string[];
  readonly body: BodySpec;
  readonly dragging: boolean;
  // What the body measures once it is settled (a girth out of reach is the nearest it gets).
  readonly onMeasured: (measured: BodySpec) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [laid, setLaid] = useState<{ readonly picture: string | null; readonly note: string | null; readonly for: string } | null>(null);
  const bodyKey = `${body.height}-${body.bust}-${body.waist}-${body.hips}`;

  // The bare mannequin, redrawn once per frame at most.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const shaped = shapeBody(model, body, { refine: !dragging });
      const drawn = drawMesh(shaped.vertices, model.faces, {
        width: WIDTH, height: HEIGHT, pxPerMetre: PX_PER_METRE * HALF, soleY: SOLE_Y * HALF,
        floorZ: floorOf(model, shaped.vertices), ss: 1,
      });
      const context = canvas.current?.getContext("2d");
      if (context && drawn.grey) {
        const pixels = context.createImageData(WIDTH, HEIGHT);
        drawn.grey.forEach((value, p) => pixels.data.set([value, value, value, 255], p * 4));
        context.putImageData(pixels, 0, 0);
      }
      if (!dragging) onMeasured(shaped.measured);
    });
    return () => cancelAnimationFrame(frame);
  }, [model, body, dragging, onMeasured]);

  // Once settled, the look laid on it.
  useEffect(() => {
    if (dragging) return;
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
  }, [garmentIds, body, bodyKey, dragging]);

  const current = laid?.for === bodyKey && !dragging ? laid : null;
  return (
    <figure className={styles.preview} aria-label="The mannequin at these sizes">
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} className={styles.canvas} aria-hidden={Boolean(current?.picture)} />
      {current?.picture ? (
        // A data URL made on request; next/image would only pass it through.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={current.picture} alt="This look laid on the mannequin at these sizes, not yet shaded" className={styles.laid} />
      ) : null}
      <figcaption className={styles.previewNote} aria-live="polite">
        {dragging ? "" : current ? (current.note ?? "A preview, not shaded · Apply to make the picture") : "Laying the look on…"}
      </figcaption>
    </figure>
  );
}
