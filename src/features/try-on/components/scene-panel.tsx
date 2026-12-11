"use client";

import Link from "next/link";
import { InfoTip } from "@/components/info-tip/info-tip";
import { LibraryPicker } from "@/features/library-assets/library-picker";
import { useEffect, useRef, useState } from "react";
import { preparePhoto } from "@/features/media/client/prepare-photo";
import { advanceScene, startScene } from "@/features/try-on/actions/scene";
import { PHOTO_INPUT_MAX_BYTES } from "@/features/try-on/photo-try-on-types";
import { useMessages } from "@/i18n/client";
import styles from "@/features/try-on/components/look-video-panel.module.css";

// "Change the scene" under a photo on the Photos page (ADR 0103): the member picks a photograph whose
// light and mood they like, and the photo is made again in it as a new photo. Pro only. Clicks stay
// inside: the viewer around it closes on a click.
export function ScenePanel({ photoId, points, onMade }: {
  readonly photoId: string;
  // The price in points, or null for an account the owner lets use things freely.
  readonly points: number | null;
  readonly onMade: (newPhotoId: string) => void;
}) {
  const t = useMessages().compose.savedPhotos.scene;
  const input = useRef<HTMLInputElement>(null);
  const [reference, setReference] = useState<{ readonly blob: Blob; readonly url: string } | null>(null);
  const [making, setMaking] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [short, setShort] = useState(false);

  useEffect(() => () => { if (reference) URL.revokeObjectURL(reference.url); }, [reference]);

  // A scene being made is checked every four seconds while the photo is open.
  useEffect(() => {
    if (!making) return;
    const timer = setInterval(() => {
      void advanceScene(making).then((next) => {
        if (!next || next.status === "processing") return;
        setMaking(null);
        if (next.status === "ready") { setReference(null); onMade(next.id); }
        else setMessage(t.failed);
      });
    }, 4000);
    return () => clearInterval(timer);
  }, [making, onMade, t.failed]);

  async function choose(file: File) {
    setMessage(""); setShort(false);
    try {
      const blob = await preparePhoto(file, { background: "#ffffff" });
      if (blob.size > PHOTO_INPUT_MAX_BYTES) throw new Error("too large");
      setReference({ blob, url: URL.createObjectURL(blob) });
    } catch { setMessage(t.unavailable); }
  }

  async function change() {
    if (!reference) return;
    setMessage(""); setShort(false);
    const form = new FormData();
    form.set("photoId", photoId); form.set("reference", reference.blob, "reference.jpg");
    const result = await startScene(form);
    if (result.status === "processing") setMaking(result.id);
    else if (result.status === "ready") { setReference(null); onMade(result.id); }
    else if (result.status === "points-short") { setMessage(t.short(result.cost, result.balance)); setShort(true); }
    else if (result.status === "failed") setMessage(t.failed);
    else setMessage(t.unavailable);
  }

  return (
    <div className={styles.panel} onClick={(event) => event.stopPropagation()}>
      <p className={styles.label}><InfoTip title={t.label}>{t.hint}</InfoTip></p>
      {making ? <p className={styles.note} role="status">{t.making}</p> : (
        <>
          <div className={styles.row}>
            {reference ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={reference.url} alt={t.referenceAlt} style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 8 }} />
            ) : null}
            <button type="button" className={styles.quiet} onClick={() => input.current?.click()}>{t.choose}</button>
            <LibraryPicker kinds={["scene"]} disabled={!!making} onSelect={asset=>{void fetch(asset.imageUrl).then(async response=>{if(!response.ok)throw Error();const blob=await response.blob();await choose(new File([blob],"scene.jpg",{type:blob.type||"image/jpeg"}));}).catch(()=>setMessage(t.unavailable));}}/>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden
              onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void choose(file); }} />
            <button type="button" className={styles.make} disabled={!reference} onClick={() => void change()}>
              {t.change(points === null ? t.free : t.points(points))}
            </button>
          </div>
        </>
      )}
      {message ? <p className={styles.note} role="alert">{message}{short ? <> <Link href="/plans">{t.getPoints}</Link></> : null}</p> : null}
    </div>
  );
}
