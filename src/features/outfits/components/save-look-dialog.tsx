"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { OUTFIT_NAME_MAX_LENGTH } from "@/features/outfits/services/save-outfit";
import { useMessages } from "@/i18n/client";
import styles from "@/features/outfits/components/save-look-dialog.module.css";

interface SaveLookDialogProps {
  readonly open: boolean;
  readonly onDismiss: () => void;
  readonly onSave: (name: string, note: string) => Promise<void>;
  // Sending a look to a friend (ADR 0030) instead of saving it: other wording and an optional note.
  readonly sendTo?: string;
}

const NOTE_MAX_LENGTH = 280;

export function SaveLookDialog({ open, onDismiss, onSave, sendTo }: SaveLookDialogProps) {
  const t = useMessages().compose.saveDialog;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setName("");
      setNote("");
      setError("");
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSaving(true);
    try {
      await onSave(name, note);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t.failed);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="save-look-title"
      aria-describedby="save-look-note"
      onCancel={(event) => {
        if (isSaving) {
          event.preventDefault();
          return;
        }
        event.preventDefault();
        onDismiss();
      }}
      onClose={() => {
        if (open) onDismiss();
      }}
    >
      <form className={styles.form} onSubmit={submit}>
        <div className={styles.heading}>
          <h2 id="save-look-title">{sendTo ? t.suggestTitle(sendTo) : t.saveTitle}</h2>
          <button type="button" className={styles.close} disabled={isSaving} onClick={onDismiss} aria-label={t.close}>
            <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
              <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <label className={styles.field}>
          <span data-required-mark>{t.lookName}</span>
          <input
            autoFocus
            name="lookName"
            autoComplete="off"
            value={name}
            maxLength={OUTFIT_NAME_MAX_LENGTH}
            required
            onChange={(event) => {
              setName(event.target.value);
              setError("");
            }}
            disabled={isSaving}
          />
        </label>

        {sendTo ? (
          <label className={styles.field}>
            <span>{t.note}</span>
            <input
              name="lookNote"
              autoComplete="off"
              value={note}
              maxLength={NOTE_MAX_LENGTH}
              onChange={(event) => setNote(event.target.value)}
              disabled={isSaving}
            />
          </label>
        ) : null}

        <p id="save-look-note" className={styles.note}>
          {sendTo ? t.noteSend(sendTo) : t.noteSave}
        </p>
        {error ? <p className={styles.error} role="alert">{error}</p> : null}

        <button
          className={styles.submit}
          type="submit"
          disabled={isSaving}
        >
          {isSaving ? (sendTo ? t.sending : t.saving) : (sendTo ? t.send : t.save)}
        </button>
      </form>
    </dialog>
  );
}
