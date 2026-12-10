"use client";
import { useRef } from "react";
import { cropBox, dragCrop, type Crop } from "./crop-box";
import styles from "./studio-bench.module.css";

// The part that stays, dragged on the picture itself; the arrow keys move it too.
export function CropOverlay({ picture, crop, onChange, label }: { readonly picture: { readonly width: number; readonly height: number }; readonly crop: Crop; readonly onChange: (crop: Crop) => void; readonly label: string }) {
  const start = useRef<{ x: number; y: number; crop: Crop } | null>(null);
  const box = cropBox(picture, crop);
  const part = (value: number) => `${value * 100}%`;
  return <div className={styles.crop} role="slider" tabIndex={0} aria-label={label} aria-orientation={box.axis === "y" ? "vertical" : "horizontal"}
    aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(box.axis === "y" ? crop.y : crop.x)} data-axis={box.axis ?? undefined}
    style={{ width: part(box.width), height: part(box.height), left: part(box.left), top: part(box.top) }}
    onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); start.current = { x: event.clientX, y: event.clientY, crop }; }}
    onPointerMove={(event) => {
      const from = start.current, frame = event.currentTarget.parentElement?.getBoundingClientRect();
      if (from && frame) onChange(dragCrop(picture, from.crop, (event.clientX - from.x) / frame.width, (event.clientY - from.y) / frame.height));
    }}
    onPointerUp={() => { start.current = null; }} onPointerCancel={() => { start.current = null; }}
    onKeyDown={(event) => {
      const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
      if (!step || !box.axis) return;
      event.preventDefault();
      onChange({ ...crop, [box.axis]: Math.min(100, Math.max(0, crop[box.axis] + step * (event.shiftKey ? 10 : 2))) });
    }} />;
}
