"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { setGarmentMeasurements } from "@/features/garments/actions/garment-actions";
import { MeasureDiagram } from "@/features/garments/components/measure-diagram";
import { SizeTip } from "@/features/garments/components/size-tip";
import { useMessages } from "@/i18n/client";
import styles from "@/features/garments/components/closet.module.css";
import {
  hasRequiredSizes,
  sizesSummary,
  MEASUREMENT_FIELDS,
  MEASUREMENT_ABBREVIATIONS,
  MEASUREMENT_DISPLAY_ORDER,
  SIZES_OF,
  type GarmentMeasurements,
  type SizeKind,
  type DrawingCut,
  type MeasurementKey,
} from "@/features/garments/measurements";

// A piece's flat sizes on its record (ADR 0052): as quiet text like the other fields, pressed to open
// a field for each size this kind has, the two the try-on needs first and the rest folded below.
// Without the two, the piece is still tried on, by the image models.

export function GarmentSizesControl({ garmentId, kind, shirt = false, cut = null, initial, canEdit }: {
  readonly garmentId: string;
  readonly kind: SizeKind;
  // A top drawn as a shirt in the measuring drawing (the Tops category).
  readonly shirt?: boolean;
  // Drawn as a blazer, a jacket or with short sleeves (its kind).
  readonly cut?: DrawingCut | null;
  readonly initial: GarmentMeasurements | undefined;
  readonly canEdit: boolean;
}) {
  const router = useRouter();
  const t = useMessages().closet.sizes;
  const [saved, setSaved] = useState<GarmentMeasurements>(initial ?? {});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  // The size being typed or pointed at, drawn dark on the measuring drawing.
  const [active, setActive] = useState<MeasurementKey | null>(null);
  const [hovered, setHovered] = useState<MeasurementKey | null>(null);
  const fieldId = (key: MeasurementKey) => `size-${garmentId}-${key}`;
  const { required, optional } = SIZES_OF[kind];
  const summary = sizesSummary(kind, saved);
  const fullSummary = sizesSummary(kind, saved, "full");
  const complete = hasRequiredSizes(kind, saved);
  const summaryItems = MEASUREMENT_DISPLAY_ORDER[kind].filter((key) => saved[key] != null).map((key) => (
    <span key={key} className={styles.detailSizeToken}>
      <span className={styles.detailSizeCode}>{MEASUREMENT_ABBREVIATIONS[key]}</span>
      <span>{saved[key]}</span>
    </span>
  ));

  if (!canEdit) return <span className={styles.detailSizesSummary} title={fullSummary || undefined} aria-label={fullSummary || undefined}>{summary ? summaryItems : t.notRecorded}</span>;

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
    <label key={key} className={styles.detailSizeField} onPointerEnter={() => setHovered(key)} onPointerLeave={() => setHovered(null)}>
      <span>
        {MEASUREMENT_FIELDS[key].label}
        <SizeTip label={MEASUREMENT_FIELDS[key].label}>{MEASUREMENT_FIELDS[key].description}</SizeTip>
      </span>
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
        id={fieldId(key)}
        onFocus={() => setActive(key)}
        onBlur={() => setActive((current) => (current === key ? null : current))}
        aria-label={t.inCm(MEASUREMENT_FIELDS[key].label)}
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
            <p>{t.measurements}</p>
            <div className={styles.detailSizeDiagram}>
              <MeasureDiagram kind={kind} shirt={shirt} cut={cut} active={active ?? hovered} values={draft} fieldId={fieldId} />
            </div>
            {required.map(field)}
            <details open={optional.some((key) => saved[key] != null)}>
              <summary>{t.moreSizes}</summary>
              <div className={styles.detailSizeOptionalFields}>{optional.map(field)}</div>
              {kind === "trousers" || kind === "shorts" ? <p>{t.riseInseam}</p> : null}
            </details>
            <div className={styles.detailSizesActions}>
              <button type="button" onClick={() => void save()} disabled={busy}>{busy ? t.saving : t.save}</button>
              <button type="button" onClick={() => setEditing(false)} disabled={busy}>{t.cancel}</button>
            </div>
          </motion.div>
        ) : (
          <motion.button
            key="show"
            type="button"
            className={`${styles.detailPriceShow} ${styles.detailSizesSummary}`}
            title={fullSummary || undefined}
            aria-label={fullSummary ? t.editSizes(fullSummary) : t.addSizes}
            data-empty={summary === "" || undefined}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            onClick={start}
          >
            {summary ? summaryItems : t.addSizes}
          </motion.button>
        )}
      </AnimatePresence>
      {!editing && summary && !complete ? (
        <small>{t.addLengthHint(kind === "trousers" || kind === "shorts" || kind === "skirt" ? "bottom" : "top")}</small>
      ) : null}
      {message ? <small role="alert">{message}</small> : null}
    </>
  );
}
