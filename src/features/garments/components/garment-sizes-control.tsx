"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { setGarmentMeasurements } from "@/features/garments/actions/garment-actions";
import styles from "@/features/garments/components/closet.module.css";
import {
  hasRequiredSizes,
  MEASUREMENT_FIELDS,
  SIZES_OF,
  type GarmentMeasurements,
  type LayeringKind,
  type MeasurementKey,
} from "@/features/garments/measurements";

// A piece's flat sizes on its record (ADR 0052): as quiet text like the other fields, pressed to open
// a field for each size this kind has, the two the try-on needs first and the rest folded below.
// Without the two, the piece is still tried on, by the image models.

export function sizesSummary(kind: LayeringKind, measurements: GarmentMeasurements | undefined): string {
  const { required, optional } = SIZES_OF[kind];
  const given = [...required, ...optional].filter((key) => measurements?.[key] != null);
  return given.map((key) => `${MEASUREMENT_FIELDS[key].label} ${measurements![key]}`).join(" · ") + (given.length ? " cm" : "");
}

export function GarmentSizesControl({ garmentId, kind, initial, canEdit }: {
  readonly garmentId: string;
  readonly kind: LayeringKind;
  readonly initial: GarmentMeasurements | undefined;
  readonly canEdit: boolean;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState<GarmentMeasurements>(initial ?? {});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const { required, optional } = SIZES_OF[kind];
  const summary = sizesSummary(kind, saved);
  const complete = hasRequiredSizes(kind, saved);

  if (!canEdit) return <>{summary || "Not recorded"}</>;

  function start() {
    setDraft(Object.fromEntries(Object.entries(saved).map(([key, value]) => [key, String(value)])));
    setMessage("");
    setEditing(true);
  }

  async function save() {
    setBusy(true);
    setMessage("");
    const result = await setGarmentMeasurements({ garmentId, measurements: draft });
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    const next: GarmentMeasurements = {};
    for (const [key, value] of Object.entries(draft)) if (value.trim() !== "") next[key as MeasurementKey] = Number(value);
    setSaved(next);
    setEditing(false);
    router.refresh();
  }

  const field = (key: MeasurementKey) => (
    <label key={key} className={styles.detailSizeField}>
      <span>{MEASUREMENT_FIELDS[key].label} <small>{MEASUREMENT_FIELDS[key].hint}</small></span>
      <input
        type="text"
        inputMode="decimal"
        className={styles.detailTextField}
        value={draft[key] ?? ""}
        onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
        onKeyDown={(event) => {
          if (event.key === "Enter") void save();
          // Kept from the dialog, whose Escape would close the whole record.
          if (event.key === "Escape") {
            event.preventDefault();
            setEditing(false);
          }
        }}
        aria-label={`${MEASUREMENT_FIELDS[key].label} in cm`}
        disabled={busy}
      />
    </label>
  );

  return (
    <>
      <AnimatePresence initial={false} mode="popLayout">
        {editing ? (
          <motion.div
            key="edit"
            className={styles.detailSizesEdit}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
          >
            <p>In cm, laid flat, as the shop lists them. These two let the try-on show your piece at its own size:</p>
            {required.map(field)}
            <details open={optional.some((key) => saved[key] != null)}>
              <summary>More sizes (optional)</summary>
              {optional.map(field)}
              {kind === "trousers" ? <p>Without the total length, rise and inseam together will do.</p> : null}
            </details>
            <div className={styles.detailSizesActions}>
              <button type="button" onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
              <button type="button" onClick={() => setEditing(false)} disabled={busy}>Cancel</button>
            </div>
          </motion.div>
        ) : (
          <motion.button
            key="show"
            type="button"
            className={styles.detailPriceShow}
            data-wrap
            data-empty={summary === "" || undefined}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            onClick={start}
          >
            {summary || "Add sizes for a truer fit"}
          </motion.button>
        )}
      </AnimatePresence>
      {!editing && summary && !complete ? (
        <small>{kind === "trousers" ? "Add the waist and total length" : "Add the shoulder and length"} to try it on at its own size.</small>
      ) : null}
      {message ? <small role="alert">{message}</small> : null}
    </>
  );
}
