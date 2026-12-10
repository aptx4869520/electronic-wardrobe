"use client";

import { LibraryPicker } from "@/features/library-assets/library-picker";
import type { LibraryAsset } from "@/features/library-assets/types";
import { STUDIO_IDS, studioSwatch, type StudioId } from "@/features/try-on/services/studio-background-ids";
import { AnimatePresence, motion } from "motion/react";
import { useRouter,useSearchParams } from "next/navigation";
import { listLibraryAssets } from "@/features/library-assets/actions";
import { useEffect, useRef, useState } from "react";
import { MorphSelect } from "@/components/morph-select/morph-select";
import { StudioModeIcon } from "@/features/model-studio/components/studio-mode-icon";
import { HangerIcon, CloseIcon, CheckIcon, PhotoUploadIcon, DownloadIcon, PencilIcon, ResetIcon } from "@/components/icons/action-icons";
import { estimate, ProgressMeter, useTicker } from "@/components/progress/progress-meter";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { GarmentImage } from "@/features/garments/components/garment-image";
import type { Garment } from "@/features/garments/types";
import type { Outfit } from "@/features/outfits/types";
import { preparePhoto } from "@/features/media/client/prepare-photo";
import { advancePhotoTryOn, listSavedPhotos, photoTryOnAllowance, startPhotoTryOn } from "@/features/try-on/actions/photo-try-on";
import { PHOTO_INPUT_MAX_BYTES, PHOTO_MAX_PRODUCTS, type PhotoTryOnResult, type SavedPhoto } from "@/features/try-on/photo-try-on-types";
import { MOTION } from "@/lib/config/motion";
import { useLocale, useMessages } from "@/i18n/client";
import { clearFlag, flagFields } from "@/components/required-field/required-field";
import { BlankPictureIcon, RunButton, StudioSide } from "@/features/photo-tools/studio-side";
import { photoToolWords } from "@/features/photo-tools/words";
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

export function PersonalPhotoStudio({ active, garments, looks, look, onSelectLook, savedPhotoId = null }: {
  readonly active: boolean; readonly garments: readonly Garment[]; readonly looks: readonly Outfit[];
  readonly look: Outfit | null; readonly onSelectLook: (id: string) => void;
  // Opened from the Photos page: start from this kept picture.
  readonly savedPhotoId?: string | null;
}) {
  const t = useMessages().compose.photoStudio;
  const words = photoToolWords(useLocale());
  const STATUS = t.status;
  const initialProduct=useSearchParams().get("product");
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
  // 2k for Pro (ADR 0103): offered only when the allowance names its price.
  const [hd, setHd] = useState(false);
  // A studio for a new photo's portrait (ADR 0103), Pro only; null is the white studio.
  const [studio, setStudio] = useState<StudioId | null>(null);
  // Or the member's own setting photo (owner, 2026-11-23), Pro only; it replaces any studio.
  const [setting, setSetting] = useState<{ readonly blob: Blob; readonly url: string } | null>(null);
  const settingInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (setting) URL.revokeObjectURL(setting.url); }, [setting]);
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
  const hdPieceCost = allowance?.status === "not-started" ? allowance.hdPieceCost ?? null : null;
  const useHd = hd && hdPieceCost !== null;
  // A new photo's first piece also makes the portrait from the face, so it costs more (owner, 2026-11-23).
  const pieceCost = allowance?.status === "not-started" ? (useHd ? hdPieceCost : allowance.pieceCost) ?? 0 : 0;
  const portraitCost = allowance?.status === "not-started" ? (useHd ? allowance.hdPortraitCost : allowance.portraitCost) ?? pieceCost : pieceCost;
  const cost = allowance?.status === "not-started" && balance !== null
    ? (pieceCount === 0 ? 0 : person && isSaved(person) ? pieceCost * pieceCount : portraitCost + pieceCost * (pieceCount - 1))
    : null;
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
      if (blob.size > PHOTO_INPUT_MAX_BYTES) throw new Error(t.tooLarge);
      if (versions.current[slot] !== version) return;
      const photo = { blob, url: URL.createObjectURL(blob) };
      if (slot === "person") setPerson(photo);
      else { setProduct(photo); setSource("upload"); }
    } catch (error) {
      if (versions.current[slot] === version) setMessage(error instanceof Error ? error.message : t.cannotOpen);
    } finally { if (versions.current[slot] === version) setPreparing(null); }
  }

  useEffect(()=>{let live=true;
    if(initialProduct&&active)void listLibraryAssets(["garment"]).then(async items=>{
      const item=items?.find(a=>a.id===initialProduct);if(!item)return;
      const response=await fetch(item.imageUrl);if(!response.ok)throw Error();const input=await response.blob();const blob=await preparePhoto(new File([input],"garment.jpg",{type:input.type||"image/jpeg"}),{background:"#ffffff"});if(blob.size>PHOTO_INPUT_MAX_BYTES)throw Error();
      if(live){setProduct({blob,url:URL.createObjectURL(blob)});setSource("upload");}
    }).catch(()=>{if(live)setMessage(t.cannotOpen);});
    return()=>{live=false;};
  },[initialProduct,active,t.cannotOpen]);

  async function chooseStoredAsset(slot:Slot,asset:LibraryAsset){
    if(busy)return;
    if(slot==="person"&&asset.kind==="model"){setPerson({savedId:asset.id,url:asset.imageUrl});return;}
    try {const response=await fetch(asset.imageUrl);if(!response.ok)throw Error();const blob=await response.blob();await acceptPhoto(slot,new File([blob],"reference.jpg",{type:blob.type||"image/jpeg"}));}catch{setMessage(t.cannotOpen);}
  }
  async function chooseStoredScene(asset:LibraryAsset){
    if(busy)return;
    if(asset.builtIn){const id=asset.id.slice(7);setStudio(id==="bright"?null:id as StudioId);setSetting(null);return;}
    try {const response=await fetch(asset.imageUrl);if(!response.ok)throw Error();const input=await response.blob();const blob=await preparePhoto(new File([input],"scene.jpg",{type:input.type||"image/jpeg"}),{background:"#ffffff"});if(blob.size>PHOTO_INPUT_MAX_BYTES)throw Error();setSetting({blob,url:URL.createObjectURL(blob)});setStudio(null);}catch{setMessage(t.cannotOpen);}
  }

  async function generate() {
    if (!person || !hasProducts || busy || !eligible) return;
    const current = ++run.current;
    setStarting(true); setMessage(""); setResult(null); setSubmitted(fingerprint); setStepStart({ step: 0, since: Date.now() });
    const form = new FormData();
    if (isSaved(person)) form.set("saved", person.savedId); else form.set("person", person.blob, "person.jpg");
    form.set("garmentIds", JSON.stringify(selectedIds));
    if (source === "upload" && product) form.set("product", product.blob, "product.jpg");
    if (useHd) form.set("hd", "1");
    if (setting && hdPieceCost !== null && !isSaved(person)) form.set("reference", setting.blob, "setting.jpg");
    else if (studio && hdPieceCost !== null && !isSaved(person)) form.set("studio", studio);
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

  // The empty frames turn red and shake, as required fields do.
  const inputs = useRef<HTMLDivElement>(null);
  const missing = [...(hasProducts ? [] : ["product"]), ...(person ? [] : ["person"])].join();
  useEffect(() => {
    for (const box of inputs.current?.querySelectorAll<HTMLElement>("[data-slot]") ?? []) if (!missing.includes(box.dataset.slot ?? "")) clearFlag(box);
  }, [missing]);
  function pressTry() {
    const empty = [...(inputs.current?.querySelectorAll<HTMLElement>("[data-slot]") ?? [])].filter((box) => missing.includes(box.dataset.slot ?? ""));
    if (empty.length) flagFields(empty); else void generate();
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
    } catch { setMessage(t.cannotDownload); }
  }

  const error = result?.status === "invalid-input" ? result.message : result && !["ready", "processing"].includes(result.status) ? STATUS[result.status] : "";
  const quotaText = allowance?.status === "not-started"
    ? balance !== null
      ? pieceCount > 0
        ? t.pointsOf(cost, balance, cost !== null && cost > balance)
        : t.haveBalance(balance, (useHd ? hdPieceCost : allowance.pieceCost) ?? 0)
      : allowance.remaining === null ? t.chooseToBegin : t.triesLeft(allowance.remaining, allowance.limit)
    : allowance ? STATUS[allowance.status] : t.checking;

  return (
    <div className={styles.studio}>
      <div ref={inputs} className={styles.work}>
      <AnimatePresence mode="wait" initial={false}>
        {ready ? (
          <motion.div key="result" className={styles.result} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: MOTION.duration.state }}>
            {/* Local previews and signed private results bypass image optimization. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ready.imageUrl} alt={t.resultAlt} />
            <div className={styles.resultActions}>
              <button type="button" className={reveal.reveal} onClick={() => setResult(null)}><span className={reveal.label}>{t.editInputs}</span><PencilIcon /></button>
              <button type="button" className={reveal.reveal} onClick={() => void download()}><span className={reveal.label}>{t.download}</span><DownloadIcon /></button>
            </div>
          </motion.div>
        ) : (
          <motion.div key="inputs" className={styles.inputs} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: MOTION.duration.state }}>
            <ImportZone slot="product" label={t.product} disabled={busy || !!preparing} preparing={preparing === "product"}
              selection={looks.length ? <div className={styles.lookChoice}><MorphSelect value={source === "look" ? look?.id ?? "" : ""} placeholder={source === "wardrobe" ? t.wardrobePieces(pieces.length) : t.savedLooks}
                singleLine ariaLabel={t.savedLookAria} options={looks.map(x => ({ value: x.id, label: x.name }))} disabled={busy || !!preparing} onChange={id => { onSelectLook(id); setSource("look"); }} /></div> : null}
              onFile={file => void acceptPhoto("product", file)}
              extra={<><button type="button" className={reveal.reveal} disabled={busy || !!preparing} onClick={() => { setPicked(selectedIds); setSearch(""); setGallery(true); }}><span className={reveal.label}>{t.wardrobe}</span><HangerIcon /></button><LibraryPicker kinds={["garment"]} disabled={busy||!!preparing} onSelect={asset=>void chooseStoredAsset("product",asset)}/></>}
              onClear={source === "upload" && product ? () => { versions.current.product++; setProduct(null); } : undefined}>
              {source === "upload" && product ? <LocalImage src={product.url} alt={t.productPreviewAlt} /> : pieces.length ? (
                <div className={styles.fan}>{pieces.slice(0, 3).map(g => <div key={g.id}><GarmentImage src={g.imageUrl} alt={g.name} fill sizes="180px" /></div>)}</div>
              ) : <div className={styles.placeholder}><BlankPictureIcon /><p>{t.productPlaceholderA}<br />{t.productPlaceholderB}</p></div>}
              {pieces.length > 0 && source !== "upload" ? <p className={styles.piecesNote}>{t.piecesNote(pieces.length)}</p> : null}
            </ImportZone>
            <div className={styles.connection} aria-hidden="true"><span /> <HangerIcon /> <span /></div>
            <ImportZone slot="person" label={isSaved(person) ? t.savedPhoto : t.yourFace} disabled={busy || !!preparing} preparing={preparing === "person"}
              onFile={file => void acceptPhoto("person", file)}
              extra={<><button type="button" className={reveal.reveal} disabled={busy || !!preparing} onClick={() => { setSavedList(null); setSavedOpen(true); void listSavedPhotos().then(list => setSavedList((list ?? []).filter(p=>!["library-scene","library-face","library-garment"].includes(p.category??"")))).catch(() => setSavedList([])); }}><span className={reveal.label}>{t.savedPhotos}</span><StudioModeIcon mode="photo" /></button><LibraryPicker kinds={["model","face"]} disabled={busy||!!preparing} onSelect={asset=>void chooseStoredAsset("person",asset)}/></>}
              onClear={person ? () => { versions.current.person++; setPerson(null); } : undefined}>
              {person ? <LocalImage src={person.url} alt={isSaved(person) ? t.savedPreviewAlt : t.faceAlt} /> : <div className={styles.placeholder}><BlankPictureIcon /><p>{t.personPlaceholderA}<br />{t.personPlaceholderB}</p></div>}
            </ImportZone>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
      <StudioSide title={t.side} about={words.photoTry} foot={<>
        {message || error ? <p role="alert" className={styles.error}>{message || error}</p> : null}
        {allowance && ["unavailable", "site-closed"].includes(allowance.status) && !busy ? <button type="button" className={`${styles.retry} ${reveal.reveal}`} onClick={() => void photoTryOnAllowance().then(setAllowance)}><span className={reveal.label}>{t.checkAgain}</span><ResetIcon /></button> : null}
        {ready ? null : <RunButton label={t.tryItOn} price={cost ? words.points(cost) : undefined} disabled={busy || !eligible || !!preparing} onClick={pressTry} />}
        {ready || busy ? <p>{t.privateNote}</p> : <p>{quotaText}</p>}
      </>}>
        {busy ? <ProgressMeter value={photoPercent(result?.status === "processing" ? result.steps : Math.max(1, selectedIds.length), stepStart.step, now - stepStart.since, isSaved(person))} detail={result?.status === "processing" ? t.tryingOn(Math.min(result.step + 1, result.steps), result.steps) : t.preparingTryOn} /> : !ready ? (
          <>
            {hdPieceCost !== null && !(person && isSaved(person)) ? (
              <div className={styles.studios} role="radiogroup" aria-label={t.background}>
                <span>{t.background}</span>
                {([null, ...STUDIO_IDS] as const).map((id) => (
                  <button key={id ?? "bright"} type="button" role="radio" aria-checked={!setting && studio === id} disabled={busy}
                    aria-label={t.studios[id ?? "bright"]} data-tip={t.studios[id ?? "bright"]} className={styles.studioSwatch}
                    style={{ background: studioSwatch(id) }} onClick={() => { setStudio(id); setSetting(null); }} />
                ))}
                <button type="button" role="radio" aria-checked={!!setting} disabled={busy} aria-label={t.ownSetting} data-tip={t.ownSetting}
                  className={`${styles.studioSwatch} ${styles.ownSetting}`}
                  style={setting ? { backgroundImage: `url(${setting.url})` } : undefined} onClick={() => settingInput.current?.click()}>
                  {setting ? null : "+"}
                </button>
                <LibraryPicker kinds={["scene"]} disabled={busy} label={t.background} onSelect={asset=>void chooseStoredScene(asset)}/>
                <input ref={settingInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => {
                  const file = event.target.files?.[0]; event.target.value = "";
                  if (!file) return;
                  void preparePhoto(file, { background: "#ffffff" }).then((blob) => {
                    if (blob.size > PHOTO_INPUT_MAX_BYTES) throw new Error(t.tooLarge);
                    setSetting({ blob, url: URL.createObjectURL(blob) });
                  }).catch((error) => setMessage(error instanceof Error ? error.message : t.cannotOpen));
                }} />
              </div>
            ) : null}
            {hdPieceCost !== null ? (
              <label className={styles.hd}>
                <input type="checkbox" role="switch" checked={hd} disabled={busy} onChange={(event) => setHd(event.target.checked)} />
                <span>{t.hd}</span><small>{person && isSaved(person) ? t.hdHint(hdPieceCost, hdPieceCost) : t.hdHint(allowance?.status === "not-started" ? allowance.hdPortraitCost ?? hdPieceCost : hdPieceCost, hdPieceCost)}</small>
              </label>
            ) : null}
            <p>{isSaved(person) ? t.shapeSaved : t.shapeNew}</p>
          </>
        ) : null}
      </StudioSide>
      <dialog ref={savedDialog} className={styles.gallery} onCancel={() => setSavedOpen(false)} aria-labelledby="photo-saved-title">
        <div className={styles.galleryHead}><h2 id="photo-saved-title">{t.savedPhotos}</h2><button type="button" aria-label={t.closeSaved} onClick={() => setSavedOpen(false)}><CloseIcon /></button></div>
        <div className={styles.galleryGrid}>{(savedList ?? []).map(p => (
          <button type="button" key={p.id} aria-pressed={isSaved(person) && person.savedId === p.id} onClick={() => { versions.current.person++; setPerson({ savedId: p.id, url: p.imageUrl }); setSavedOpen(false); }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className={styles.galleryImage}><img src={p.imageUrl} alt={t.savedAlt} className={styles.localImage} /></span>
          </button>
        ))}</div>
        {savedList && !savedList.length ? <p>{t.savedEmpty}</p> : null}
        {savedList === null ? <p>{t.loadingPhotos}</p> : null}
      </dialog>
      <dialog ref={dialog} className={styles.gallery} onCancel={() => setGallery(false)} aria-labelledby="photo-wardrobe-title">
        <div className={styles.galleryHead}><h2 id="photo-wardrobe-title">{t.yourWardrobe}</h2><button type="button" aria-label={t.closeWardrobe} onClick={() => setGallery(false)}><CloseIcon /></button></div>
        <input type="search" placeholder={t.findPiece} aria-label={t.findPieceAria} value={search} onChange={e => setSearch(e.target.value)} />
        <div className={styles.galleryGrid}>{garments.filter(g => garmentHasPhoto(g) && `${g.name} ${g.category}`.toLowerCase().includes(search.toLowerCase())).map(g => (
          <button type="button" key={g.id} aria-pressed={picked.includes(g.id)} onClick={() => setPicked(old => old.includes(g.id) ? old.filter(id => id !== g.id) : old.length < PHOTO_MAX_PRODUCTS ? [...old, g.id] : old)}>
            <span className={styles.galleryImage}><GarmentImage src={g.imageUrl} alt="" fill sizes="140px" /></span><span>{g.name}</span>{picked.includes(g.id) ? <CheckIcon /> : null}
          </button>
        ))}</div>
        {!garments.length ? <p>{t.wardrobeEmpty}</p> : null}
        <div className={styles.galleryFoot}><span>{t.selectedCount(picked.length, PHOTO_MAX_PRODUCTS)}</span><button type="button" className={reveal.reveal} disabled={!picked.length} onClick={() => { setIds(picked); setSource("wardrobe"); setGallery(false); }}><span className={reveal.label}>{t.usePieces}</span><CheckIcon /></button></div>
      </dialog>
    </div>
  );
}

function LocalImage({ src, alt }: { readonly src: string; readonly alt: string }) {
  // Object URLs exist only in this tab and are revoked when replaced/unmounted.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={styles.localImage} src={src} alt={alt} />;
}

function ImportZone({ slot, label, children, disabled, preparing, onFile, onClear, extra, selection }: {
  readonly slot: Slot; readonly label: string; readonly children: React.ReactNode; readonly disabled: boolean; readonly preparing: boolean;
  readonly onFile: (file: File) => void; readonly onClear?: () => void; readonly extra?: React.ReactNode; readonly selection?: React.ReactNode;
}) {
  const t = useMessages().compose.photoStudio;
  const input = useRef<HTMLInputElement>(null); const [over, setOver] = useState(false);
  return <section className={styles.zone} data-over={over || undefined} aria-label={t.importLabel(label)} tabIndex={0}
    onDragOver={e => { e.preventDefault(); if (!disabled) setOver(true); }} onDragLeave={() => setOver(false)}
    onDrop={e => { e.preventDefault(); setOver(false); const file = e.dataTransfer.files[0]; if (file && !disabled) onFile(file); }}
    onPaste={e => { const file = e.clipboardData.files[0]; if (file && !disabled) { e.preventDefault(); onFile(file); } }}>
    <div className={styles.zoneHead}><h2>{label}</h2>{onClear ? <button type="button" aria-label={t.removeZone(label)} disabled={disabled} onClick={onClear}><CloseIcon /></button> : null}</div>
    <div className={styles.preview} data-slot={slot} data-flag tabIndex={-1}>{children}</div>
    <div className={styles.selection}>{selection}</div>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" aria-label={t.uploadZone(label)} className={styles.fileInput} disabled={disabled} onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) onFile(file); }} />
    <div className={styles.importActions}>
      <button type="button" className={reveal.reveal} disabled={disabled} onClick={() => input.current?.click()}><span className={reveal.label}>{t.upload}</span><PhotoUploadIcon /></button>
      {extra}
    </div>
    <p className={styles.dropHint}>{preparing ? t.preparingPhoto : t.dropHint}</p>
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
