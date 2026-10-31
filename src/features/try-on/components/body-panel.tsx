"use client";

import { holdBody, rangesAt } from "@/features/try-on/body/body-key";
import type { BodySpec } from "@/features/try-on/body/body-model";
import styles from "@/features/try-on/components/body-panel.module.css";

const SLIDERS: readonly { readonly name: keyof BodySpec; readonly label: string }[] = [
  { name: "height", label: "Height" },
  { name: "shoulders", label: "Shoulders" },
  { name: "waist", label: "Waist" },
  { name: "hips", label: "Hips" },
];

// The mannequin's sizes (ADR 0054): four sliders beside it. Moving one previews the body; Apply makes
// the try-on on it. Nothing is kept about the member's own body: the sizes live in the page's address.
export function BodyPanel({ draft, applied, measured, isDefault, onChange, onApply, onReset, onClose }: {
  readonly draft: BodySpec;
  readonly applied: BodySpec;
  // What the drafted body measures, once settled: a girth out of reach is the nearest it gets.
  readonly measured: BodySpec | null;
  readonly isDefault: boolean;
  readonly onChange: (body: BodySpec, dragging: boolean) => void;
  readonly onApply: () => void;
  readonly onReset: () => void;
  readonly onClose: () => void;
}) {
  const ranges = rangesAt(draft.height);
  const changed = SLIDERS.some(({ name }) => draft[name] !== applied[name]);
  const set = (name: keyof BodySpec, value: number, dragging: boolean) => onChange(holdBody({ ...draft, [name]: value }), dragging);

  return (
    <section className={styles.panel} aria-labelledby="body-panel-title">
      <div className={styles.head}>
        <p className={styles.eyebrow} id="body-panel-title">Mannequin sizes</p>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close the sizes">×</button>
      </div>
      {SLIDERS.map(({ name, label }) => {
        const [min, max] = ranges[name];
        const reached = measured && name !== "height" ? Math.round(measured[name]) : null;
        const short = reached !== null && Math.abs(reached - draft[name]) >= 1;
        return (
          <label key={name} className={styles.slider}>
            <span className={styles.label}>{label}</span>
            <span className={styles.value}>
              {draft[name]} cm
              {short ? <span className={styles.reached}> · reaches {reached}</span> : null}
            </span>
            <input
              type="range"
              min={min}
              max={max}
              step={1}
              value={draft[name]}
              onChange={(event) => set(name, Number(event.currentTarget.value), event.currentTarget.dataset.dragging === "1")}
              onPointerDown={(event) => {
                event.currentTarget.dataset.dragging = "1";
              }}
              onPointerUp={(event) => {
                event.currentTarget.dataset.dragging = "";
                set(name, Number(event.currentTarget.value), false);
              }}
              aria-valuetext={`${draft[name]} centimetres`}
            />
          </label>
        );
      })}
      <p className={styles.hint}>Measured as a tape would: shoulders across the back. Each new size is a new try-on.</p>
      <div className={styles.buttons}>
        <button type="button" className={styles.apply} onClick={onApply} disabled={!changed}>Apply</button>
        <button type="button" onClick={onReset} disabled={isDefault}>Reset</button>
      </div>
    </section>
  );
}
