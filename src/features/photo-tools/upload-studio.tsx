"use client";
import Link from "next/link";
import { OpenIcon } from "@/components/icons/action-icons";
import { LibraryPicker } from "@/features/library-assets/library-picker";
import { listLibraryAssets } from "@/features/library-assets/actions";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/i18n/client";
import { preparePhoto } from "@/features/media/client/prepare-photo";
import { keepOwnPhoto } from "@/features/try-on/actions/photo-try-on";
import { PHOTO_INPUT_MAX_BYTES } from "@/features/try-on/photo-try-on-types";
import { LookVideoPanel } from "@/features/try-on/components/look-video-panel";
import { PhotoToolPanel, ToolIcon } from "./photo-tool-panel";
import type { StudioAction } from "./options";
import { photoToolAllowance } from "./actions";
import { photoToolWords } from "./words";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import styles from "./photo-tools.module.css";
export function UploadStudio({ action = "edit", active = true }: { readonly action?: StudioAction; readonly active?: boolean }) {
  const router = useRouter(),params=useSearchParams();
  const initialSource=params.get("source");
  const t = photoToolWords(useLocale()); const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<{ id: string; url: string } | null>(null);
  const [allowed, setAllowed] = useState<boolean | null>(null); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  const [playing, setPlaying] = useState<string | null>(null); const lock = useRef(false);
  useEffect(() => { let live = true; void photoToolAllowance().then(v => { if (live) setAllowed(v?.allowed ?? false); }); return () => { live = false; }; }, []);
  useEffect(()=>{let live=true;if(initialSource)void listLibraryAssets(["garment","model","photo"]).then(items=>{const item=items?.find(a=>a.id===initialSource);if(live&&item)setPhoto({id:item.id,url:item.imageUrl});});return()=>{live=false;};},[initialSource]);
  useEffect(() => () => { if (photo?.url.startsWith("blob:")) URL.revokeObjectURL(photo.url); }, [photo]);
  async function choose(file: File) {
    if (lock.current) return; lock.current = true; setBusy(true); setMessage("");
    try {
      const blob = await preparePhoto(file, { background: "#ffffff" }); if (blob.size > PHOTO_INPUT_MAX_BYTES) throw new Error("large");
      const form = new FormData(); form.set("photo", blob, "photo.jpg"); const kept = await keepOwnPhoto(form);
      if (kept.status !== "ready") throw new Error("unavailable");
      setPhoto({ id: kept.id, url: kept.imageUrl }); setPlaying(null);
    } catch { setMessage(t.invalid); }
    finally { setBusy(false); lock.current = false; }
  }
  return <section className={styles.studio} data-empty={!photo && action !== "model-create" || undefined} data-create={action === "model-create" || undefined}>
    <p>{action === "model-create" ? t.createHint : t.intro}</p>
    {action !== "model-create" ? <div className={styles.uploadStage}>
    <div className={styles.uploadArea} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (allowed && event.dataTransfer.files[0]) void choose(event.dataTransfer.files[0]); }}>
      {photo ? playing ? <video src={playing} controls autoPlay muted playsInline style={{ maxWidth: "100%", maxHeight: 420 }} /> : <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.url} alt={t.source} />
      </> : <p>{t.uploadFirst}</p>}
      <button className={`${styles.tool} ${reveal.reveal}`} type="button" disabled={busy || !allowed} onClick={() => input.current?.click()}><span className={reveal.label}>{photo ? t.replace : t.choose}</span><ToolIcon kind="upload" /></button>
      <LibraryPicker kinds={action==="packshot"?["garment","photo"]:["model","photo","garment"]} disabled={busy||!allowed} onSelect={asset=>{setPhoto({id:asset.id,url:asset.imageUrl});setPlaying(null);}}/>
      <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void choose(file); }} />
      {allowed === false ? <p className={styles.note}>{t.pro}</p> : null}
    </div>
    </div> : null}
    {photo || action === "model-create" ? <>
      {action !== "video" ? <PhotoToolPanel key={`${photo?.id ?? "new"}-${action}`} photoId={action === "model-create" ? null : photo?.id ?? null} imageUrl={photo?.url ?? ""} initialKind={action} onMade={id => { if (active && window.location.pathname === "/model") router.push(`/photos?${action==="model-create"?"view=models&":""}new=${encodeURIComponent(id)}`); }} /> : photo ? <LookVideoPanel key={`video-${photo.id}`} photoId={photo.id} onPlay={setPlaying} /> : null}
      <Link className={`${styles.tool} ${reveal.reveal}`} href="/photos"><span className={reveal.label}>{t.backPhotos}</span><OpenIcon /></Link>
    </> : null}
    {message ? <p role="alert">{message}</p> : null}
  </section>;
}
