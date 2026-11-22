"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MorphSelect } from "@/components/morph-select/morph-select";
import { BodyIcon, HangerIcon, CloseIcon, CheckIcon, PhotoUploadIcon, PhotoGalleryIcon, DownloadIcon, PencilIcon, ResetIcon } from "@/components/icons/action-icons";
import { estimate, ProgressMeter, useTicker } from "@/components/progress/progress-meter";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { GarmentImage } from "@/features/garments/components/garment-image";
import type { Garment } from "@/features/garments/types";
import type { Outfit } from "@/features/outfits/types";
import { preparePhoto } from "@/features/media/client/prepare-photo";
import { advancePhotoTryOn, listSavedPhotos, photoTryOnAllowance, startPhotoTryOn } from "@/features/try-on/actions/photo-try-on";
import { PHOTO_INPUT_MAX_BYTES, PHOTO_MAX_PRODUCTS, type PhotoTryOnResult, type SavedPhoto } from "@/features/try-on/photo-try-on-types";
import { MOTION } from "@/lib/config/motion";
import { garmentHasPhoto } from "@/features/wardrobe/member-wardrobe";
import styles from "@/features/model-studio/components/personal-photo-studio.module.css";

type Slot = "person" | "product";
// FASHN's usual times (measured 2026-11-13): the first piece also makes the full-length portrait from
// the face, so it takes far longer than each later piece. The bar moves by time between updates.
const FIRST_STEP_MS = 75_000;
const LATER_STEP_MS = 25_000;
const stepMs = (step: number, fromSaved: boolean) => step === 0 && !fromSaved ? FIRST_STEP_MS : LATER_STEP_MS;
interface LocalPhoto { readonly blob: Blob; readonly url: string }
// A kept full-length picture from the Photos page (ADR 0070), worn instead of a face photo.
interface SavedPerson { readonly savedId: string; readonly url: string }
const isSaved = (p: LocalPhoto | SavedPerson | null): p is SavedPerson => Boolean(p && "savedId" in p);
const STATUS: Record<string, string> = {
  "sign-in-required": "Sign in to use your own photo.", unavailable: "Photo try-on is unavailable right now. Try again shortly.",
  "quota-exceeded": "Your new try-ons are used for today.", "site-closed": "Today's try-ons are used up. Please return tomorrow.",
  failed: "This try-on did not finish. Your inputs are still here to try again.",
  "points-short": "You need more points for this try-on. Get points on the Plans page.",
};

export function PersonalPhotoStudio({ active, garments, looks, look, onSelectLook, savedPhotoId = null }: {
  readonly active: boolean; readonly garments: readonly Garment[]; readonly looks: readonly Outfit[];
  readonly look: Outfit | null; readonly onSelectLook: (id: string) => void;
  // Opened from the Photos page: start from this kept picture.
  readonly savedPhotoId?: string | null;
}) {
  const [person, setPerson] = useState<LocalPhoto | SavedPerson | null>(null);
  const [savedList, setSavedList] = useState<readonly SavedPhoto[] | null>(null);
  const [savedOpen, setSavedOpen] = useState(false);
  const savedDialog = useRef<HTMLDialogElement>(null);
  const [product, setProduct] = useState<LocalPhoto | null>(null);
  const [source, setSource] = useState<"look" | "wardrobe" | "upload">(look ? "look" : "upload");
  const [ids, setIds] = useState<string[]>([]);
  const [preparing, setPreparing] = useState<Slot | null>(null);
  const [message, setMessage] = useState("");
  const [allowance, setAllowance] = useState<PhotoTryOnResult | null>(null);
  const [result, setResult] = useState<PhotoTryOnResult | null>(null);
  const [submitted, setSubmitted] = useState("");
  const [starting, setStarting] = useState(false);
  const [stepStart, setStepStart] = useState({ step: 0, since: 0 });
  const [gallery, setGallery] = useState(false);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const run = useRef(0);
  const versions = useRef({ person: 0, product: 0 });
  const router = useRouter();
  const busy = starting || result?.status === "processing";
  const now = useTicker(busy);
  const selectedIds = source === "look" ? [...(look?.garmentIds ?? [])] : source === "wardrobe" ? ids : [];
  const pieces = selectedIds.flatMap(id => garments.find(g => g.id === id) ?? []);
  const fingerprint = `${person?.url ?? ""}|${source}|${source === "upload" ? product?.url ?? "" : selectedIds.join(",")}`;
  const ready = result?.status === "ready" && submitted === fingerprint ? result : null;
  const hasProducts = source === "upload" ? !!product : pieces.length > 0 && pieces.length === selectedIds.length;
  // Points this try-on takes (ADR 0082): each piece put on, one for an uploaded product photo.
  const pieceCount = source === "upload" ? (product ? 1 : 0) : pieces.length;
  const balance = allowance?.status === "not-started" ? allowance.balance ?? null : null;
  const cost = allowance?.status === "not-started" && balance !== null ? (allowance.pieceCost ?? 0) * pieceCount : null;
  const eligible = allowance?.status === "not-started" && (allowance.remaining === null || allowance.remaining > 0)
    && (cost === null || balance === null || balance >= cost);

  useEffect(() => () => { if (person && !isSaved(person)) URL.revokeObjectURL(person.url); }, [person]);
  useEffect(() => {
    if (!savedPhotoId) return;
    let live = true;
    listSavedPhotos().then(list => { const found = list?.find(p => p.id === savedPhotoId);
      if (live && found) setPerson({ savedId: found.id, url: found.imageUrl }); }).catch(() => undefined);
    return () => { live = false; };
  }, [savedPhotoId]);
  useEffect(() => {
    const box = savedDialog.current;
    if (savedOpen) box?.showModal();
    return () => { box?.close(); };
  }, [savedOpen]);
  useEffect(() => () => { if (product) URL.revokeObjectURL(product.url); }, [product]);
  useEffect(() => () => { run.current++; versions.current.person++; versions.current.product++; }, []);
  useEffect(() => {
    if (!active) return;
    let live = true;
    photoTryOnAllowance().then(value => { if (live) setAllowance(value); }).catch(() => { if (live) setAllowance({ status: "unavailable" }); });
    return () => { live = false; };
  }, [active]);
  useEffect(() => {
    const box = dialog.current;
    if (gallery) box?.showModal();
    return () => { box?.close(); };
  }, [gallery]);

  async function acceptPhoto(slot: Slot, file: File) {
    if (busy) return;
    const version = ++versions.current[slot];
    setMessage(""); setPreparing(slot);
    try {
      const blob = await preparePhoto(file, { background: "#ffffff" });
      if (blob.size > PHOTO_INPUT_MAX_BYTES) throw new Error("This photo is still too large. Choose a smaller or simpler image.");
      if (versions.current[slot] !== version) return;
      const photo = { blob, url: URL.createObjectURL(blob) };
      if (slot === "person") setPerson(photo);
      else { setProduct(photo); setSource("upload"); }
    } catch (error) {
      if (versions.current[slot] === version) setMessage(error instanceof Error ? error.message : "This photo could not be opened.");
    } finally { if (versions.current[slot] === version) setPreparing(null); }
  }

  async function generate() {
    if (!person || !hasProducts || busy || !eligible) return;
    const current = ++run.current;
    setStarting(true); setMessage(""); setResult(null); setSubmitted(fingerprint); setStepStart({ step: 0, since: Date.now() });
    const form = new FormData();
    if (isSaved(person)) form.set("saved", person.savedId); else form.set("person", person.blob, "person.jpg");
    form.set("garmentIds", JSON.stringify(selectedIds));
    if (source === "upload" && product) form.set("product", product.blob, "product.jpg");
    try {
      let next = await startPhotoTryOn(form);
      if (current !== run.current) return;
      if (next.status === "processing" && next.step > 0) setStepStart({ step: next.step, since: Date.now() });
      setStarting(false); setResult(next);
      while (next.status === "processing" && current === run.current) {
        await new Promise(resolve => setTimeout(resolve, 3000));
        if (current !== run.current) return;
        next = await advancePhotoTryOn(next.id);
        if (current !== run.current) return;
        const reached = next.status === "processing" ? next.step : null;
        if (reached !== null) setStepStart(s => s.step === reached ? s : { step: reached, since: Date.now() });
        setResult(next);
      }
      // A finished photo try-on opens on the Photos page, where it is kept.
      if (next.status === "ready" && current === run.current) {
        router.push(`/photos?new=${encodeURIComponent(next.id)}`);
        return;
      }
      if (current === run.current) setAllowance(await photoTryOnAllowance());
    } catch { if (current === run.current) { setStarting(false); setResult({ status: "unavailable" }); } }
  }

  async function download() {
    if (!ready) return;
    try {
      const refreshed = await advancePhotoTryOn(ready.id);
      if (refreshed.status !== "ready") throw new Error("unavailable");
      const response = await fetch(refreshed.imageUrl);
      if (!response.ok) throw new Error("unavailable");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a"); link.href = url; link.download = "my-wardrobe-try-on.jpg"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setMessage("The image could not be downloaded. Please try again."); }
  }

  const error = result?.status === "invalid-input" ? result.message : result && !["ready", "processing"].includes(result.status) ? STATUS[result.status] : "";
  const quotaText = allowance?.status === "not-started"
    ? balance !== null
      ? pieceCount > 0
        ? `${cost} points of your ${balance}${cost !== null && cost > balance ? " · get more on the Plans page" : ""}`
        : `You have ${balance} points · ${allowance.pieceCost ?? 0} a piece`
      : allowance.remaining === null ? "Choose your photo and a product to begin" : `${allowance.remaining} of ${allowance.limit} try-ons left today`
    : allowance ? STATUS[allowance.status] : "Checking availability…";

  return (
    <div className={styles.studio}>
      <AnimatePresence mode="wait" initial={false}>
        {ready ? (
          <motion.div key="result" className={styles.result} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: MOTION.duration.state }}>
            {/* Local previews and signed private results bypass image optimization. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ready.imageUrl} alt="Generated full-length portrait wearing the selected pieces in a white studio" />
            <div className={styles.resultActions}>
              <button type="button" className={reveal.reveal} onClick={() => setResult(null)}><span className={reveal.label}>Edit inputs</span><PencilIcon /></button>
              <button type="button" className={reveal.reveal} onClick={() => void download()}><span className={reveal.label}>Download</span><DownloadIcon /></button>
            </div>
          </motion.div>
        ) : (
          <motion.div key="inputs" className={styles.inputs} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: MOTION.duration.state }}>
            <ImportZone label="Product" disabled={busy || !!preparing} preparing={preparing === "product"}
              selection={looks.length ? <div className={styles.lookChoice}><MorphSelect value={source === "look" ? look?.id ?? "" : ""} placeholder={source === "wardrobe" ? `${pieces.length} wardrobe pieces` : "Saved looks"}
                singleLine ariaLabel="Saved look for photo try-on" options={looks.map(x => ({ value: x.id, label: x.name }))} disabled={busy || !!preparing} onChange={id => { onSelectLook(id); setSource("look"); }} /></div> : null}
              onFile={file => void acceptPhoto("product", file)}
              extra={<button type="button" className={reveal.reveal} disabled={busy || !!preparing} onClick={() => { setPicked(selectedIds); setSearch(""); setGallery(true); }}><span className={reveal.label}>Wardrobe</span><PhotoGalleryIcon /></button>}
              onClear={source === "upload" && product ? () => { versions.current.product++; setProduct(null); } : undefined}>
              {source === "upload" && product ? <LocalImage src={product.url} alt="Product photo preview" /> : pieces.length ? (
                <div className={styles.fan}>{pieces.slice(0, 3).map(g => <div key={g.id}><GarmentImage src={g.imageUrl} alt={g.name} fill sizes="180px" /></div>)}</div>
              ) : <div className={styles.placeholder}><HangerIcon /><p>A piece from your wardrobe,<br />or a product photo</p></div>}
              {pieces.length > 0 && source !== "upload" ? <p className={styles.piecesNote}>{pieces.length} {pieces.length === 1 ? "piece" : "pieces"}</p> : null}
            </ImportZone>
            <div className={styles.connection} aria-hidden="true"><span /> <HangerIcon /> <span /></div>
            <ImportZone label={isSaved(person) ? "Saved photo" : "Your face"} disabled={busy || !!preparing} preparing={preparing === "person"}
              onFile={file => void acceptPhoto("person", file)}
              extra={<button type="button" className={reveal.reveal} disabled={busy || !!preparing} onClick={() => { setSavedList(null); setSavedOpen(true); void listSavedPhotos().then(list => setSavedList(list ?? [])).catch(() => setSavedList([])); }}><span className={reveal.label}>Saved photos</span><PhotoGalleryIcon /></button>}
              onClear={person ? () => { versions.current.person++; setPerson(null); } : undefined}>
              {person ? <LocalImage src={person.url} alt={isSaved(person) ? "Saved full-length photo preview" : "Your face reference preview"} /> : <div className={styles.placeholder}><BodyIcon /><p>A clear, front-facing portrait<br />White studio · full-length result</p></div>}
            </ImportZone>
          </motion.div>
        )}
      </AnimatePresence>
      <div className={styles.footer}>
        {busy ? <ProgressMeter value={photoPercent(result?.status === "processing" ? result.steps : Math.max(1, selectedIds.length), stepStart.step, now - stepStart.since, isSaved(person))} detail={result?.status === "processing" ? `Trying on piece ${Math.min(result.step + 1, result.steps)} of ${result.steps}` : "Preparing your try-on"} /> : !ready ? (
          <>
            <button type="button" className={`${styles.generate} ${reveal.reveal}`} disabled={!person || !hasProducts || !eligible || !!preparing} onClick={() => void generate()}><span className={reveal.label}>Try it on</span><HangerIcon /></button>
            <p>{quotaText}</p>
          </>
        ) : <p>Private to your account</p>}
        {!ready && !busy ? <p className={styles.shapeNote}>{isSaved(person) ? "Pieces already in this photo may stay unless a new piece replaces them. Photos with simple clothes work best." : "Body proportions are AI-generated."}</p> : null}
        {message || error ? <p role="alert" className={styles.error}>{message || error}</p> : null}
        {allowance && ["unavailable", "site-closed"].includes(allowance.status) && !busy ? <button type="button" className={`${styles.retry} ${reveal.reveal}`} onClick={() => void photoTryOnAllowance().then(setAllowance)}><span className={reveal.label}>Check again</span><ResetIcon /></button> : null}
      </div>
      <dialog ref={savedDialog} className={styles.gallery} onCancel={() => setSavedOpen(false)} aria-labelledby="photo-saved-title">
        <div className={styles.galleryHead}><h2 id="photo-saved-title">Saved photos</h2><button type="button" aria-label="Close saved photos" onClick={() => setSavedOpen(false)}><CloseIcon /></button></div>
        <div className={styles.galleryGrid}>{(savedList ?? []).map(p => (
          <button type="button" key={p.id} aria-pressed={isSaved(person) && person.savedId === p.id} onClick={() => { versions.current.person++; setPerson({ savedId: p.id, url: p.imageUrl }); setSavedOpen(false); }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className={styles.galleryImage}><img src={p.imageUrl} alt="Saved full-length photo" className={styles.localImage} /></span>
          </button>
        ))}</div>
        {savedList && !savedList.length ? <p>Finished photo try-ons are kept on the Photos page and appear here.</p> : null}
        {savedList === null ? <p>Loading your photos…</p> : null}
      </dialog>
      <dialog ref={dialog} className={styles.gallery} onCancel={() => setGallery(false)} aria-labelledby="photo-wardrobe-title">
        <div className={styles.galleryHead}><h2 id="photo-wardrobe-title">Your wardrobe</h2><button type="button" aria-label="Close wardrobe picker" onClick={() => setGallery(false)}><CloseIcon /></button></div>
        <input type="search" placeholder="Find a piece" aria-label="Find a wardrobe piece" value={search} onChange={e => setSearch(e.target.value)} />
        <div className={styles.galleryGrid}>{garments.filter(g => garmentHasPhoto(g) && `${g.name} ${g.category}`.toLowerCase().includes(search.toLowerCase())).map(g => (
          <button type="button" key={g.id} aria-pressed={picked.includes(g.id)} onClick={() => setPicked(old => old.includes(g.id) ? old.filter(id => id !== g.id) : old.length < PHOTO_MAX_PRODUCTS ? [...old, g.id] : old)}>
            <span className={styles.galleryImage}><GarmentImage src={g.imageUrl} alt="" fill sizes="140px" /></span><span>{g.name}</span>{picked.includes(g.id) ? <CheckIcon /> : null}
          </button>
        ))}</div>
        {!garments.length ? <p>Add photos to your Closet to choose them here, or upload a product directly.</p> : null}
        <div className={styles.galleryFoot}><span>{picked.length} / {PHOTO_MAX_PRODUCTS} selected</span><button type="button" className={reveal.reveal} disabled={!picked.length} onClick={() => { setIds(picked); setSource("wardrobe"); setGallery(false); }}><span className={reveal.label}>Use pieces</span><CheckIcon /></button></div>
      </dialog>
    </div>
  );
}

function LocalImage({ src, alt }: { readonly src: string; readonly alt: string }) {
  // Object URLs exist only in this tab and are revoked when replaced/unmounted.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={styles.localImage} src={src} alt={alt} />;
}

function ImportZone({ label, children, disabled, preparing, onFile, onClear, extra, selection }: {
  readonly label: string; readonly children: React.ReactNode; readonly disabled: boolean; readonly preparing: boolean;
  readonly onFile: (file: File) => void; readonly onClear?: () => void; readonly extra?: React.ReactNode; readonly selection?: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null); const [over, setOver] = useState(false);
  return <section className={styles.zone} data-over={over || undefined} aria-label={`${label} import`} tabIndex={0}
    onDragOver={e => { e.preventDefault(); if (!disabled) setOver(true); }} onDragLeave={() => setOver(false)}
    onDrop={e => { e.preventDefault(); setOver(false); const file = e.dataTransfer.files[0]; if (file && !disabled) onFile(file); }}
    onPaste={e => { const file = e.clipboardData.files[0]; if (file && !disabled) { e.preventDefault(); onFile(file); } }}>
    <div className={styles.zoneHead}><h2>{label}</h2>{onClear ? <button type="button" aria-label={`Remove ${label.toLowerCase()}`} disabled={disabled} onClick={onClear}><CloseIcon /></button> : null}</div>
    <div className={styles.preview}>{children}</div>
    <div className={styles.selection}>{selection}</div>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" aria-label={`Upload ${label.toLowerCase()}`} className={styles.fileInput} disabled={disabled} onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) onFile(file); }} />
    <div className={styles.importActions}>
      <button type="button" className={reveal.reveal} disabled={disabled} onClick={() => input.current?.click()}><span className={reveal.label}>Upload</span><PhotoUploadIcon /></button>
      {extra}
    </div>
    <p className={styles.dropHint}>{preparing ? "Preparing photo…" : "or drop an image here"}</p>
  </section>;
}

// Done pieces plus the current piece's estimated share, each piece weighted by how long it usually takes.
function photoPercent(steps: number, step: number, elapsedMs: number, fromSaved: boolean): number {
  const ms = (i: number) => stepMs(i, fromSaved);
  const total = Array.from({ length: steps }, (_, i) => ms(i)).reduce((a, b) => a + b, 0);
  const done = Array.from({ length: Math.min(step, steps) }, (_, i) => ms(i)).reduce((a, b) => a + b, 0);
  const current = step < steps ? ms(step) * estimate(0, 0.95, Math.max(0, elapsedMs), ms(step)) : 0;
  return (done + current) / total * 100;
}
