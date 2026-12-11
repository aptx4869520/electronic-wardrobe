"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { uploadGarmentPhoto, type UploadStage } from "@/features/media/client/upload-garment-photo";
import { checkPhoto, photoAdvice } from "@/features/media/client/photo-check";
import { useMessages } from "@/i18n/client";
import styles from "@/features/garments/components/closet.module.css";

type Role = "front" | "back";

// A piece written down without a photo (owner, 2026-11-22) gets one here, in the photo's place: the
// same upload as adding a piece (prepared in the browser, background removed, free since ADR 0099).
export function GarmentAddPhoto({ garmentId }: { readonly garmentId: string }) {
  const router = useRouter();
  const t = useMessages().closet.addPhoto;
  const STAGE_LABELS: Record<UploadStage, string> = {
    preparing: t.stagePreparing,
    uploading: t.stageUploading,
    processing: t.stageProcessing,
  };
  const inputs = { front: useRef<HTMLInputElement>(null), back: useRef<HTMLInputElement>(null) };
  const [files, setFiles] = useState<Record<Role, { readonly file: File; readonly url: string } | null>>({ front: null, back: null });
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [advice, setAdvice] = useState("");

  // Previews are local object URLs; they are let go when replaced or when this closes.
  useEffect(() => () => {
    for (const chosen of Object.values(files)) if (chosen) URL.revokeObjectURL(chosen.url);
  }, [files]);

  function choose(role: Role, file: File | null) {
    setError("");
    setFiles((current) => ({ ...current, [role]: file ? { file, url: URL.createObjectURL(file) } : null }));
    setAdvice("");
    if (file) void checkPhoto(file).then((check) => setAdvice(photoAdvice(check) ?? ""));
  }

  async function save() {
    if (!files.front) return;
    setBusy(true);
    setError("");
    try {
      const stages: Partial<Record<Role, string>> = {};
      const show = () => setStatus((["front", "back"] as const).filter((role) => stages[role])
        .map((role) => `${role === "front" ? t.front : t.back} · ${stages[role]}`).join("  ·  "));
      await Promise.all((["front", "back"] as const).map(async (role) => {
        const file = files[role]?.file;
        if (!file) return;
        await uploadGarmentPhoto(garmentId, role, file, (stage) => { stages[role] = STAGE_LABELS[stage]; show(); });
        stages[role] = t.done;
        show();
      }));
      router.refresh();
    } catch (caught) {
      setStatus("");
      setError(caught instanceof Error && caught.message ? caught.message : t.error);
      setBusy(false);
    }
  }

  const pick = (role: Role, label: string) => (
    <button type="button" className={styles.addPhotoPick} data-filled={Boolean(files[role]) || undefined} disabled={busy}
      onClick={() => inputs[role].current?.click()}>
      {files[role] ? (
        // A local object URL preview; next/image cannot optimize blob: URLs.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={files[role].url} alt="" />
      ) : <span aria-hidden="true">+</span>}
      <small data-required-mark={role === "front" || undefined}>{label}</small>
      <input ref={inputs[role]} type="file" hidden accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        onChange={(event) => choose(role, event.target.files?.[0] ?? null)} />
    </button>
  );

  return (
    <div className={styles.addPhoto}>
      <p className={styles.addPhotoTitle}>{t.title}</p>
      <p className={styles.addPhotoHint}>{t.hint}</p>
      <div className={styles.addPhotoPicks}>
        {pick("front", t.front)}
        {pick("back", t.back)}
      </div>
      <button type="button" className={styles.addPhotoSave} disabled={!files.front || busy} onClick={save}>
        {busy ? t.adding : t.add}
      </button>
      <p className={styles.addPhotoStatus} role="status" aria-live="polite">{error || status || advice}</p>
    </div>
  );
}
