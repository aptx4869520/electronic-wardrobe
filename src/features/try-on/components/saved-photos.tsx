"use client";

import Link from "next/link";
import { useState } from "react";
import { DownloadIcon, HangerIcon, TrashIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { deleteSavedPhoto, listSavedPhotos } from "@/features/try-on/actions/photo-try-on";
import type { SavedPhoto } from "@/features/try-on/photo-try-on-types";
import styles from "@/features/try-on/components/saved-photos.module.css";

const DATE = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric" });

// The member's kept full-length pictures (ADR 0070): download one, delete one, or wear new pieces
// on it (Model → Your photo try-on, starting from this picture instead of a face photo).
export function SavedPhotos({ photos: initial }: { readonly photos: readonly SavedPhoto[] }) {
  const [photos, setPhotos] = useState(initial);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");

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
        <p>Your full-length photo try-ons, private to your account. Wear new pieces on one without uploading your face again.</p>
      </header>
      {message ? <p role="alert" className={styles.error}>{message}</p> : null}
      {photos.length ? (
        <ul className={styles.grid}>
          {photos.map(photo => (
            <li key={photo.id} className={styles.card}>
              {/* Signed private images bypass image optimization. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.imageUrl} alt={`Photo try-on from ${DATE.format(new Date(photo.createdAt))}`} loading="lazy" />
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
                    <Link href={`/model?photo=${encodeURIComponent(photo.id)}`} className={reveal.reveal}><span className={reveal.label}>Try on</span><HangerIcon /></Link>
                    <button type="button" className={reveal.reveal} onClick={() => void download(photo.id)}><span className={reveal.label}>Download</span><DownloadIcon /></button>
                    <button type="button" className={reveal.reveal} onClick={() => setConfirming(photo.id)}><span className={reveal.label}>Delete</span><TrashIcon /></button>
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
    </div>
  );
}
