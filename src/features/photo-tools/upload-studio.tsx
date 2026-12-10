"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { clearFlag, flagFields } from "@/components/required-field/required-field";
import { listLibraryAssets } from "@/features/library-assets/actions";
import { LibraryPicker } from "@/features/library-assets/library-picker";
import { preparePhoto } from "@/features/media/client/prepare-photo";
import { keepOwnPhoto } from "@/features/try-on/actions/photo-try-on";
import { LookVideoPanel } from "@/features/try-on/components/look-video-panel";
import { PHOTO_INPUT_MAX_BYTES } from "@/features/try-on/photo-try-on-types";
import { useLocale } from "@/i18n/client";
import { photoToolAllowance } from "./actions";
import type { Crop } from "./crop-box";
import { CropOverlay } from "./crop-overlay";
import type { StudioAction } from "./options";
import { PhotoToolPanel, ToolIcon } from "./photo-tool-panel";
import { BlankPictureIcon } from "./studio-side";
import { photoToolWords } from "./words";
import styles from "./studio-bench.module.css";

interface ChosenPhoto { readonly id: string; readonly url: string; readonly width?: number; readonly height?: number }

// One Studio tool (layout A, owner 2026-12-10): the photo at left, the tool's settings at right. The
// photo stays when the tool changes.
export function UploadStudio({ action = "edit", active = true }: { readonly action?: StudioAction; readonly active?: boolean }) {
  const router = useRouter(), params = useSearchParams();
  const initialSource = params.get("source");
  const t = photoToolWords(useLocale());
  const input = useRef<HTMLInputElement>(null), frame = useRef<HTMLDivElement>(null), lock = useRef(false);
  const [photo, setPhoto] = useState<ChosenPhoto | null>(null);
  const [crop, setCrop] = useState<Crop>({ ratio: "3:4", x: 50, y: 50 });
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void photoToolAllowance().then((value) => { if (live) setAllowed(value?.allowed ?? false); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    let live = true;
    if (initialSource) void listLibraryAssets(["garment", "model", "photo"]).then((items) => {
      const item = items?.find((asset) => asset.id === initialSource);
      if (live && item) choose({ id: item.id, url: item.imageUrl });
    });
    return () => { live = false; };
  }, [initialSource]);
  useEffect(() => () => { if (photo?.url.startsWith("blob:")) URL.revokeObjectURL(photo.url); }, [photo?.url]);

  function choose(next: ChosenPhoto) {
    setPhoto(next); setPlaying(null); setMessage("");
    setCrop((current) => ({ ...current, x: 50, y: 50 }));
    if (frame.current) clearFlag(frame.current);
  }
  async function upload(file: File) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMessage("");
    try {
      const blob = await preparePhoto(file, { background: "#ffffff" });
      if (blob.size > PHOTO_INPUT_MAX_BYTES) throw new Error("large");
      const form = new FormData(); form.set("photo", blob, "photo.jpg");
      const kept = await keepOwnPhoto(form);
      if (kept.status !== "ready") throw new Error("unavailable");
      choose({ id: kept.id, url: kept.imageUrl });
    } catch { setMessage(t.invalid); }
    finally { setBusy(false); lock.current = false; }
  }

  const creating = action === "model-create";
  const shown = creating ? null : photo;
  const measured = shown?.width && shown.height ? { width: shown.width, height: shown.height } : null;
  const needPhoto = photo ? undefined : () => { if (frame.current) flagFields([frame.current]); };
  return <div className={styles.bench}>
    <div className={styles.stage}>
      <div ref={frame} className={styles.frame} data-flag tabIndex={-1} aria-busy={busy} style={measured ? { "--w": measured.width, "--h": measured.height } as CSSProperties : undefined}
        onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file && allowed && !creating) void upload(file); }}>
        {shown ? playing && action === "video" ? <video src={playing} controls autoPlay muted playsInline /> : <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown.url} alt={t.source} onLoad={(event) => {
            const { naturalWidth: width, naturalHeight: height } = event.currentTarget;
            setPhoto((current) => current?.url === shown.url && current.width !== width ? { ...current, width, height } : current);
          }} />
          {action === "crop" && measured ? <CropOverlay picture={measured} crop={crop} onChange={setCrop} label={t.cropFrame} /> : null}
        </> : creating ? <span className={styles.blank}><BlankPictureIcon /></span>
          : <button type="button" className={styles.blank} aria-label={t.choosePhoto} disabled={busy || !allowed} onClick={() => input.current?.click()}><BlankPictureIcon /></button>}
        {creating ? null : <div className={styles.corner}>
          <button type="button" className={reveal.reveal} aria-label={shown ? t.replace : t.choose} disabled={busy || !allowed} onClick={() => input.current?.click()}><span className={reveal.label}>{shown ? t.replace : t.choose}</span><ToolIcon kind="upload" /></button>
          <LibraryPicker kinds={action === "packshot" ? ["garment", "photo"] : ["model", "photo", "garment"]} disabled={busy || !allowed} onSelect={(asset) => choose({ id: asset.id, url: asset.imageUrl })} />
          <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void upload(file); }} />
        </div>}
      </div>
      {message ? <p className={styles.stageNote} role="alert">{message}</p> : null}
    </div>
    {action === "video"
      ? <LookVideoPanel key={photo?.id ?? "none"} studio photoId={photo?.id ?? null} onPlay={setPlaying} needPhoto={needPhoto} />
      : <PhotoToolPanel key={action} photoId={creating ? null : photo?.id ?? null} imageUrl={photo?.url ?? ""} initialKind={action} crop={crop} onCrop={setCrop} needPhoto={creating ? undefined : needPhoto}
        onMade={(id) => { if (active && window.location.pathname === "/model") router.push(`/photos?${creating ? "view=models&" : ""}new=${encodeURIComponent(id)}`); }} />}
  </div>;
}
