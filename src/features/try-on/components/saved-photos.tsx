"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CloseIcon, DownloadIcon, TrashIcon } from "@/components/icons/action-icons";
import { deleteSavedPhoto, listSavedPhotos } from "@/features/try-on/actions/photo-try-on";
import type { SavedPhoto } from "@/features/try-on/photo-try-on-types";
import styles from "@/features/try-on/components/saved-photos.module.css";

const DATE = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric" });

// The member's kept full-length pictures (ADR 0070): open one large, download it or delete it. Wearing
// new pieces on one starts from Model → Your photo try-on → Saved photos.
export function SavedPhotos({ photos: initial, names }: { readonly photos: readonly SavedPhoto[]; readonly names: Readonly<Record<string, string>> }) {
  // What a photo wore (ADR 0072), or nothing when it was not recorded.
  const worn = (photo: SavedPhoto) => photo.garmentIds === null ? "Pieces not recorded"
    : photo.garmentIds.length === 0 ? "Uploaded product"
    : photo.garmentIds.flatMap(id => names[id] ?? []).join(" · ") || null;
  const [photos, setPhotos] = useState(initial);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState<SavedPhoto | null>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const box = viewer.current;
    if (open) box?.showModal();
    return () => { box?.close(); };
  }, [open]);

  async function remove(id: string) {
    setBusy(id); setMessage("");
    try {
      if (!(await deleteSavedPhoto(id))) throw new Error("unavailable");
      setPhotos(old => old.filter(p => p.id !== id)); setConfirming(null);
    } catch { setMessage("This photo could not be deleted. Please try again."); }
    finally { setBusy(null); }
  }

  async function download(id: string) {
    setMessage("");
    try {
      // Signed links expire; ask for a fresh one first.
      const fresh = (await listSavedPhotos())?.find(p => p.id === id);
      if (!fresh) throw new Error("unavailable");
      const response = await fetch(fresh.imageUrl);
      if (!response.ok) throw new Error("unavailable");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a"); link.href = url; link.download = "my-wardrobe-photo.jpg"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setMessage("The photo could not be downloaded. Please try again."); }
  }

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1>Photos</h1>
        <p>Your full-length photo try-ons, private to your account. To wear new pieces on one, choose Saved photos in Model’s photo try-on.</p>
      </header>
      {message ? <p role="alert" className={styles.error}>{message}</p> : null}
      {photos.length ? (
        <ul className={styles.grid}>
          {photos.map(photo => (
            <li key={photo.id} className={styles.card}>
              {/* Signed private images bypass image optimization. */}
              <button type="button" className={styles.thumb} onClick={() => setOpen(photo)} aria-label={`Open the photo from ${DATE.format(new Date(photo.createdAt))} larger${photo.garmentIds !== null && worn(photo) ? `, wearing ${worn(photo)}` : ""}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.imageUrl} alt={`Photo try-on from ${DATE.format(new Date(photo.createdAt))}`} loading="lazy" />
                {worn(photo) ? <span className={styles.worn} aria-hidden="true">{worn(photo)}</span> : null}
              </button>
              <div className={styles.meta}>
                <time dateTime={photo.createdAt}>{DATE.format(new Date(photo.createdAt))}</time>
                {confirming === photo.id ? (
                  <span className={styles.confirm}>
                    <span>Delete this photo?</span>
                    <button type="button" className={styles.danger} disabled={busy === photo.id} onClick={() => void remove(photo.id)}>Delete</button>
                    <button type="button" disabled={busy === photo.id} onClick={() => setConfirming(null)}>Keep</button>
                  </span>
                ) : (
                  <span className={styles.actions}>
                    {/* Labels float above the icons, so the row never shifts under the pointer. */}
                    <button type="button" aria-label="Download" data-tip="Download" onClick={() => void download(photo.id)}><DownloadIcon /></button>
                    <button type="button" aria-label="Delete" data-tip="Delete" onClick={() => setConfirming(photo.id)}><TrashIcon /></button>
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.empty}>
          <p>No photos yet. Finished photo try-ons appear here.</p>
          <Link href="/model?photo=new" className={styles.start}>Make a photo try-on</Link>
        </div>
      )}
      <dialog ref={viewer} className={styles.viewer} onCancel={() => setOpen(null)} onClick={() => setOpen(null)} aria-label="Photo">
        {open ? (
          <>
            <figure className={styles.viewerFigure}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={open.imageUrl} alt={`Photo try-on from ${DATE.format(new Date(open.createdAt))}`} />
              {worn(open) ? <figcaption>{worn(open)}</figcaption> : null}
            </figure>
            <button type="button" className={styles.viewerClose} aria-label="Close photo" onClick={() => setOpen(null)}><CloseIcon /></button>
          </>
        ) : null}
      </dialog>
    </div>
  );
}
