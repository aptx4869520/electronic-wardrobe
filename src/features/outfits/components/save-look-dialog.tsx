"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { OUTFIT_NAME_MAX_LENGTH } from "@/features/outfits/services/save-outfit";
import styles from "@/features/outfits/components/save-look-dialog.module.css";

interface SaveLookDialogProps {
  readonly open: boolean;
  readonly onDismiss: () => void;
  readonly onSave: (name: string) => Promise<void>;
}

export function SaveLookDialog({ open, onDismiss, onSave }: SaveLookDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setName("");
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
      await onSave(name);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "This look could not be saved.");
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
          <h2 id="save-look-title">Save look</h2>
          <button type="button" disabled={isSaving} onClick={onDismiss} aria-label="Close save look">
            Close
          </button>
        </div>

        <label className={styles.field}>
          <span>Look name</span>
          <input
            autoFocus
            name="lookName"
            autoComplete="off"
            value={name}
            maxLength={OUTFIT_NAME_MAX_LENGTH}
            onChange={(event) => {
              setName(event.target.value);
              setError("");
            }}
            disabled={isSaving}
          />
        </label>

        <p id="save-look-note" className={styles.note}>
          This creates a new look and keeps it in this browser. Existing looks are not changed.
        </p>
        {error ? <p className={styles.error} role="alert">{error}</p> : null}

        <button
          className={styles.submit}
          type="submit"
          disabled={isSaving || name.trim().length === 0}
        >
          {isSaving ? "Saving…" : "Save"}
        </button>
      </form>
    </dialog>
  );
}
