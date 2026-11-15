"use client";

import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useEffect, useRef, type PointerEvent } from "react";
import { GarmentImage } from "@/features/garments/components/garment-image";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/presentation-3d/components/garment-tilt-view.module.css";

const TILT = MOTION.tilt;
// A press that moves less than this is a tap, which flips the piece.
const TAP_PIXELS = 6;

export interface GarmentTiltViewProps {
  readonly frontSrc: string;
  // Without a back photo there is nothing to flip to.
  readonly backSrc?: string;
  readonly label: string;
  readonly sizes: string;
  // Which side faces the viewer; the page's front and back thumbnails choose it too.
  readonly side: "front" | "back";
  readonly onSideChange: (side: "front" | "back") => void;
}

// A piece's 3D view (owner, 2026-11-13, replacing the full-turn card): the photo leans towards the
// pointer, up to a few degrees, and flips to its back on a tap or from the back thumbnail. A mouse tilts it by
// hovering; on a touch screen it tilts while dragged and settles on release. CSS 3D only, so the
// photo stays as sharp as in 2D and no WebGL loads.
export function GarmentTiltView({ frontSrc, backSrc, label, sizes, side, onSideChange }: GarmentTiltViewProps) {
  const stage = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; moved: number } | null>(null);
  const showingBack = side === "back" && Boolean(backSrc);
  // -1 … 1 across the stage, eased towards the pointer.
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const x = useSpring(pointerX, TILT.follow);
  const y = useSpring(pointerY, TILT.follow);
  const flip = useSpring(showingBack ? 180 : 0, TILT.flip);
  useEffect(() => { flip.set(showingBack ? 180 : 0); }, [flip, showingBack]);
  const rotateY = useTransform([x, flip], ([across, turned]: number[]) => across * TILT.maxTurn + turned);
  const rotateX = useTransform(y, (down) => -down * TILT.maxLean);
  const shadowX = useTransform(x, (across) => -across * TILT.shadowShift);
  const shadowScale = useTransform(x, (across) => 1 - Math.abs(across) * 0.12);

  function aim(event: PointerEvent<HTMLDivElement>) {
    const box = stage.current?.getBoundingClientRect();
    if (!box) return;
    pointerX.set(Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1)));
    pointerY.set(Math.max(-1, Math.min(1, ((event.clientY - box.top) / box.height) * 2 - 1)));
  }

  function settle() {
    pointerX.set(0);
    pointerY.set(0);
  }

  function turn() {
    if (backSrc) onSideChange(showingBack ? "front" : "back");
  }

  return (
    <div
      ref={stage}
      className={styles.stage}
      style={{ perspective: TILT.perspective }}
      role="group"
      aria-label={`${label}, 360° view. Move over it to tilt it${backSrc ? "; tap it to see the other side" : ""}.`}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse") aim(event);
        else if (press.current) {
          press.current.moved = Math.max(press.current.moved, Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y));
          aim(event);
        }
      }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse") settle(); }}
      onPointerDown={(event) => { press.current = { x: event.clientX, y: event.clientY, moved: 0 }; }}
      onPointerUp={(event) => {
        const tap = press.current && press.current.moved < TAP_PIXELS;
        press.current = null;
        if (event.pointerType !== "mouse") settle();
        if (tap) turn();
      }}
      onPointerCancel={() => { press.current = null; settle(); }}
    >
      <motion.div className={styles.shadow} style={{ x: shadowX, scaleX: shadowScale }} aria-hidden="true" />
      <motion.div className={styles.card} style={{ rotateX, rotateY }}>
        <div className={styles.face} aria-hidden={showingBack}>
          <GarmentImage src={frontSrc} alt={`${label} — Front`} fill sizes={sizes} />
        </div>
        {backSrc ? (
          <div className={`${styles.face} ${styles.back}`} aria-hidden={!showingBack}>
            <GarmentImage src={backSrc} alt={`${label} — Back`} fill sizes={sizes} />
          </div>
        ) : null}
      </motion.div>
    </div>
  );
}
