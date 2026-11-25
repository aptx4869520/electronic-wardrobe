"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DatePicker, todayIso } from "@/components/date-picker/date-picker";
import { PriceInput } from "@/components/price-input/price-input";
import { MAX_PURCHASE_PRICE } from "@/features/garments/constants";
import { archiveGarment, unarchiveGarment } from "@/features/garments/actions/archive-actions";
import {
  ARCHIVE_REASONS,
  SOLD_CHANNELS,
  type ArchiveReason,
  type GarmentArchive,
  type SoldChannel,
} from "@/features/garments/repositories/current-member-garment-repository";
import { useCurrencySymbol } from "@/features/preferences/components/price-format";
import { useMessages } from "@/i18n/client";
import styles from "@/features/garments/components/archive.module.css";

// Moving a piece into the archive, or editing one there (owner, 2026-11-26; sample dialog in
// docs/proposals/sold-list-samples.html). Only the day is needed; the price and where it was sold show
// for a sale. An archived piece can also go back to the closet from here.
export function ArchiveDialog({ garment, onClose, afterArchive }: {
  readonly garment: { readonly id: string; readonly name: string; readonly archive?: GarmentArchive };
  readonly onClose: () => void;
  // Where to go once a piece from the closet is archived (its record closes).
  readonly afterArchive?: () => void;
}) {
  const t = useMessages().closet.archive;
  const router = useRouter();
  const symbol = useCurrencySymbol();
  const dialog = useRef<HTMLDialogElement>(null);
  const editing = Boolean(garment.archive);
  const [reason, setReason] = useState<ArchiveReason>(garment.archive?.reason ?? "sold");
  const [on, setOn] = useState(garment.archive?.on ?? todayIso());
  const [price, setPrice] = useState(garment.archive?.soldPrice != null ? String(garment.archive.soldPrice) : "");
  const [channel, setChannel] = useState<SoldChannel | null>(garment.archive?.soldChannel ?? null);
  const [note, setNote] = useState(garment.archive?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  async function save() {
    setBusy(true); setMessage("");
    const result = await archiveGarment(garment.id, {
      reason, on, note,
      soldPrice: reason === "sold" && price !== "" ? Number(price) : null,
      soldChannel: reason === "sold" ? channel : null,
    });
    setBusy(false);
    if (!result.ok) { setMessage(result.message); return; }
    dialog.current?.close();
    if (!editing) afterArchive?.();
    router.refresh();
  }

  async function restore() {
    setBusy(true); setMessage("");
    const result = await unarchiveGarment(garment.id);
    setBusy(false);
    if (!result.ok) { setMessage(result.message); return; }
    dialog.current?.close();
    router.refresh();
  }

  // Rendered at the end of the page: opened from the piece record, whose fixed dark styles would
  // otherwise reach into this light dialog.
  return createPortal(
    <dialog ref={dialog} className={styles.dialog} onClose={onClose} onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }}>
      <form className={styles.form} onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <h2 className={styles.title}>{editing ? t.editTitle(garment.name) : t.title(garment.name)}</h2>
        {editing ? null : <p className={styles.body}>{t.body}</p>}

        <fieldset className={styles.field}>
          <legend>{t.reason}</legend>
          <div className={styles.chips}>
            {ARCHIVE_REASONS.map((value) => (
              <button key={value} type="button" className={styles.chip} aria-pressed={reason === value} onClick={() => setReason(value)}>
                {t.reasons[value]}
              </button>
            ))}
          </div>
        </fieldset>

        <div className={styles.two}>
          <div className={styles.field}>
            <span className={styles.label}>{t.on[reason]}</span>
            <DatePicker label={t.on[reason]} value={on} max={todayIso()} onChange={(next) => setOn(next || todayIso())} />
          </div>
          {reason === "sold" ? (
            <label className={styles.field}>
              <span className={styles.label}>{t.soldPrice} <small>{t.optional}</small></span>
              <PriceInput className={styles.input} value={price} onChange={setPrice} max={MAX_PURCHASE_PRICE} placeholder={symbol} />
            </label>
          ) : null}
        </div>

        {reason === "sold" ? (
          <fieldset className={styles.field}>
            <legend>{t.soldChannel} <small>{t.optional}</small></legend>
            <div className={styles.chips}>
              {SOLD_CHANNELS.map((value) => (
                <button key={value} type="button" className={styles.chip} aria-pressed={channel === value}
                  onClick={() => setChannel(channel === value ? null : value)}>
                  {t.channels[value]}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}

        <label className={styles.field}>
          <span className={styles.label}>{t.note} <small>{t.optional}</small></span>
          <input className={styles.input} value={note} maxLength={300} placeholder={t.notePlaceholder} onChange={(event) => setNote(event.target.value)} />
        </label>

        {message ? <p className={styles.message} role="alert">{message}</p> : null}
        <div className={styles.actions}>
          {editing ? <button type="button" className={styles.restore} onClick={() => void restore()} disabled={busy}>{t.restore}</button> : null}
          <button type="button" className={styles.quiet} onClick={() => dialog.current?.close()} disabled={busy}>{t.cancel}</button>
          <button type="submit" className={styles.primary} disabled={busy}>{editing ? t.save : t.confirm}</button>
        </div>
      </form>
    </dialog>,
    document.body,
  );
}
