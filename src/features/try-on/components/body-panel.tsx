"use client";

import { MorphSelect } from "@/components/morph-select/morph-select";
import { BodyIcon, CheckIcon, ResetIcon, CollapseIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { bodyId, holdBody, rangesAt } from "@/features/try-on/body/body-key";
import type { BodyMeasurementKey, BodySpec } from "@/features/try-on/body/body-model";
import { BODY_TEMPLATE_CHOICES, BODY_TEMPLATE_REVISION, bodyForTemplate, isBodyTemplateId } from "@/features/try-on/body/body-templates";
import styles from "@/features/try-on/components/body-panel.module.css";

const SLIDERS: readonly { readonly name: BodyMeasurementKey; readonly label: string; readonly help: string }[] = [
  { name: "height", label: "Height", help: "Barefoot, floor to the top of your head." },
  { name: "shoulders", label: "Shoulders", help: "Straight between the two bony shoulder points; not around the back or across the outer arms." },
  { name: "chest", label: "Chest", help: "Around the fullest chest, tape level and arms relaxed." },
  { name: "waist", label: "Waist", help: "Around the natural waist, without pulling the tape tight." },
  { name: "hips", label: "Hips", help: "Around the fullest seat, with feet together." },
];

// The mannequin's sizes (ADR 0054): five measured controls beside it. Moving one previews the body; Apply makes
// the try-on on it. Nothing is kept about the member's own body: the sizes live in the page's address.
export function BodyPanel({ draft, applied, measured, isDefault, onChange, onApply, onReset, onCollapse, expanded, onExpandedChange }: {
  readonly draft: BodySpec;
  readonly applied: BodySpec;
  // What the drafted body measures, once settled: a girth out of reach is the nearest it gets.
  readonly measured: BodySpec | null;
  readonly isDefault: boolean;
  readonly onChange: (body: BodySpec, dragging: boolean) => void;
  readonly onApply: () => void;
  readonly onReset: () => void;
  readonly onCollapse: () => void;
  readonly expanded?: boolean;
  readonly onExpandedChange?: (open: boolean) => void;
}) {
  const ranges = rangesAt(draft.height);
  const changed = bodyId(draft) !== bodyId(applied);
  const savedShape = !!draft.template && (draft.templateRevision ?? 1) !== BODY_TEMPLATE_REVISION;
  const selected = BODY_TEMPLATE_CHOICES.find((option) => option.id === (draft.template ?? "reference"))!;
  const set = (name: BodyMeasurementKey, value: number, dragging: boolean) => onChange(holdBody({ ...draft, [name]: value }), dragging);

  return (
    <section className={styles.panel} aria-labelledby="body-panel-title">
      <details open={expanded} onToggle={(event) => {
        if (event.currentTarget.open !== expanded) onExpandedChange?.(event.currentTarget.open);
      }}>
        <summary className={styles.head}>
          <BodyIcon />
          <span className={styles.eyebrow} id="body-panel-title">Sizes</span>
          <span className={styles.summaryShape}>{selected.label}</span>
          <svg className={styles.chevron} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </summary>
        <div className={styles.controls}>
          <div className={styles.template}>
            <span className={styles.label}>Shape</span>
            <MorphSelect
              className={styles.shapeSelect}
              value={savedShape ? "saved" : draft.template ?? "reference"}
              ariaLabel="Shape"
              ariaDescribedBy="body-template-help"
              options={[
                ...(savedShape ? [{ value: "saved", label: `${selected.label} · saved shape`, disabled: true }] : []),
                ...BODY_TEMPLATE_CHOICES.map((option) => ({ value: option.id, label: option.label })),
              ]}
              onChange={(id) => {
                if (id === "reference" || isBodyTemplateId(id)) onChange(bodyForTemplate(id), false);
              }}
            />
            <p className={styles.srOnly} id="body-template-help">{selected.help}{" "}{savedShape ? "Choose a preset to start from the newly styled shapes." : "Choosing a shape sets its starting measurements; fine-tune them below."}</p>
          </div>
          {SLIDERS.map(({ name, label, help }) => {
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
                  aria-label={label}
                  aria-describedby={`body-help-${name}`}
                  aria-valuetext={`${draft[name]} centimetres`}
                />
              <span className={styles.srOnly} id={`body-help-${name}`}>{help}</span>
              </label>
            );
          })}
          <p className={styles.hint}>Body measurements in cm. Approximate shape; fabric fit isn’t simulated.</p>
          <div className={styles.buttons}>
            <button type="button" className={`${styles.apply} ${reveal.reveal}`} onClick={onApply} disabled={!changed}><span className={reveal.label}>Apply</span><CheckIcon /></button>
            <button type="button" className={reveal.reveal} onClick={onReset} disabled={isDefault}><span className={reveal.label}>Reset</span><ResetIcon /></button>
            <button type="button" className={reveal.reveal} onClick={onCollapse}><span className={reveal.label}>Collapse</span><CollapseIcon /></button>
          </div>
        </div>
      </details>
    </section>
  );
}
