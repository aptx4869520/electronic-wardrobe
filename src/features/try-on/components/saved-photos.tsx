"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CloseIcon, DownloadIcon, TrashIcon, HangerIcon, BodyIcon, PhotoUploadIcon } from "@/components/icons/action-icons";
import { deleteSavedPhoto, listSavedPhotos } from "@/features/try-on/actions/photo-try-on";
import { deleteMannequinLook, listMannequinLooks } from "@/features/try-on/actions/try-on";
import type { SavedPhoto } from "@/features/try-on/photo-try-on-types";
import { useLocale, useMessages } from "@/i18n/client";
import { LookVideoPanel } from "@/features/try-on/components/look-video-panel";
import { ScenePanel } from "@/features/try-on/components/scene-panel";
import { advancePendingPhotoTools } from "@/features/photo-tools/actions";
import { AllMediaIcon, CategoryIcon, SceneIcon } from "@/features/media-collections/icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { PhotoToolPanel, ToolIcon } from "@/features/photo-tools/photo-tool-panel";
import { assetWords } from "@/features/library-assets/words";
import { photoToolWords } from "@/features/photo-tools/words";
import type { PhotoCategory } from "@/features/photo-tools/options";
import { CollectionPicker } from "@/features/media-collections/collection-picker";
import { LibraryNav } from "@/features/media-collections/library-nav";
import { savedMediaUrl } from "@/features/media-collections/actions";
import styles from "@/features/try-on/components/saved-photos.module.css";

// The two kinds of finished picture the Photos page keeps, each on its own tab.
export type SavedKind = "photo" | "look";
const KIND = {
  photo: {
    list: listSavedPhotos, remove: deleteSavedPhoto,
    startHref: "/model?photo=new", file: "my-wardrobe-photo.jpg",
  },
  look: {
    list: listMannequinLooks, remove: deleteMannequinLook,
    startHref: "/model", file: "my-wardrobe-look.jpg",
  },
} as const;

// The member's kept pictures (ADR 0070): photo try-ons, or looks on the mannequin, one tab each. Open
// one large, download it or delete it. Wearing new pieces on a photo starts from Model → Your photo
// try-on → Saved photos.
// `openId`: a picture to show large at once (a photo try-on that just finished).
export function SavedPhotos({ photos: initial, names, kind = "photo", openId = null, pro = null, embedded = false, asModels = false }: {
  readonly embedded?: boolean;
  readonly asModels?: boolean;
  readonly photos: readonly SavedPhoto[];
  readonly names: Readonly<Record<string, string>>;
  readonly kind?: SavedKind;
  readonly openId?: string | null;
  // Pro adds their own photos and changes a photo's scene (ADR 0103); null for everyone else.
  readonly pro?: { readonly scenePoints: number | null } | null;
}) {
  const t = useMessages().compose.savedPhotos;
  const locale = useLocale();
  const tools = photoToolWords(locale),assetsWords=assetWords(locale);
  const [category, setCategory] = useState<PhotoCategory | "all" | "look">("all");
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const DATE = new Intl.DateTimeFormat(locale === "zh-TW" ? "zh-TW" : "en", { year: "numeric", month: "short", day: "numeric" });
  const text = { ...KIND[kind], ...t[kind] };
  // What a photo wore (ADR 0072), or nothing when it was not recorded.
  const pieces = (photo: SavedPhoto): readonly string[] => photo.garmentIds === null ? [t.notRecorded]
    : photo.garmentIds.length === 0 ? [t.uploadedProduct]
    : photo.garmentIds.flatMap(id => names[id] ?? []);
  const worn = (photo: SavedPhoto) => pieces(photo).join(" · ") || null;
  const [photos, setPhotos] = useState(initial);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [receipt, setReceipt] = useState("");
  const [open, setOpen] = useState<SavedPhoto | null>(() => initial.find(p => p.id === openId) ?? null);
  const viewer = useRef<HTMLDialogElement>(null);
  const [pendingTools, setPendingTools] = useState(0);
  useEffect(() => {
    let live = true; let polling = false;
    async function poll() {
      if (polling) return; polling = true;
      try {
        const state = await advancePendingPhotoTools(); if (!live) return;
        setPendingTools(state.pending);
        if (state.changed) {
          const [fresh, looks] = await Promise.all([listSavedPhotos(), listMannequinLooks()]);
          if (live && fresh && looks && !embedded) setPhotos([...fresh, ...looks].sort((a,b) => b.createdAt.localeCompare(a.createdAt)));
        }
      } finally { polling = false; }
    }
    void poll(); const timer = setInterval(() => void poll(), 7000);
    return () => { live = false; clearInterval(timer); };
  }, [embedded]);

  // Closed by a click: the photo it returns focus to should look untouched, not keyboard-selected.
  // Closed by Escape: focus stays on the photo, for whoever is moving by keyboard.
  const closedByPointer = useRef(false);
  const close = (byPointer: boolean) => { closedByPointer.current = byPointer; setOpen(null); setPlaying(null); };
  // A look video played in the photo's place (ADR 0103).
  const [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => {
    const box = viewer.current;
    if (open) box?.showModal();
    return () => {
      if (!box?.open) return;
      box.close();
      if (closedByPointer.current && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    };
  }, [open]);

  async function remove(id: string) {
    setBusy(id); setMessage("");
    try {
      if (!(await (photos.find(p => p.id === id)?.side ? KIND.look.remove(id) : KIND.photo.remove(id)))) throw new Error("unavailable");
      setPhotos(old => old.filter(p => p.id !== id)); setConfirming(null);
    } catch { setMessage(text.deleteFailed); }
    finally { setBusy(null); }
  }

  // A new photo (their own, or a changed scene) joins the list and opens large.
  async function showNew(id: string) {
    const fresh = await listSavedPhotos();
    if (!fresh) return;
    if (!embedded) setPhotos(old => [...fresh, ...old.filter(p => p.side)]);
    setPlaying(null);
    setOpen(fresh.find(p => p.id === id) ?? null);
  }

  async function download(id: string) {
    setMessage("");
    try {
      // Signed links expire; ask for a fresh one first.
      const url = await savedMediaUrl(id);
      if (!url) throw new Error("unavailable");
      const response = await fetch(url);
      if (!response.ok) throw new Error("unavailable");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = objectUrl; link.download = blob.type === "image/png" ? text.file.replace(/\.jpg$/, ".png") : text.file; link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch { setMessage(text.downloadFailed); }
  }

  return (
    <div className={embedded ? styles.embedded : styles.page}>
      <header className={styles.head}>
        {!embedded ? <><h1>{t.title}</h1><LibraryNav media="photos" /></> : null}
        <div className={styles.categoryBar} style={asModels?{display:"none"}:undefined}>
          <div className={styles.categoryOptions} data-open={categoriesOpen} inert={!categoriesOpen} aria-hidden={!categoriesOpen}>
            <div className={styles.categoryTrack}>
              {(["all", "try-on", "look", "upload", "edit", "crop", "reframe", "upscale", "model-create", "model-swap", "face-swap", "packshot", "background-remove", "scene"] as const).map(value => {
                const label = value === "look" ? tools.model : tools[value];
                return <button key={value} type="button" className={`${styles.categoryOption} ${reveal.reveal}`} aria-label={label} aria-pressed={category === value} onClick={() => setCategory(value)}>
                  {value === "all" ? <AllMediaIcon/> : value === "try-on" ? <HangerIcon/> : value === "look" ? <BodyIcon/> : value === "upload" ? <PhotoUploadIcon/> : value === "scene" ? <SceneIcon/> : <ToolIcon kind={value}/>}
                  <span className={`${reveal.label} ${reveal.labelAfter}`}>{label}</span>
                </button>;
              })}
            </div>
          </div>
          <button type="button" className={`${styles.categoryOption} ${reveal.reveal}`} aria-label={tools.categories} aria-expanded={categoriesOpen} data-filtered={category !== "all" || undefined} onClick={() => setCategoriesOpen(value => !value)}><CategoryIcon/><span className={`${reveal.label} ${reveal.labelAfter}`}>{tools.categories}</span></button>
        </div>
      </header>
      {pendingTools > 0 ? <p role="status" className={styles.meta}>{tools.making}</p> : null}
      {message ? <p role="alert" className={styles.error}>{message}</p> : null}
      {photos.filter(photo => category === "all" || (category === "look" ? !!photo.side : !photo.side && (photo.category ?? "try-on") === category)).length ? (
        <ul className={styles.grid} data-kind={kind}>
          {photos.filter(photo => category === "all" || (category === "look" ? !!photo.side : !photo.side && (photo.category ?? "try-on") === category)).map(photo => (
            <li key={photo.id} className={styles.card}>
              {/* Signed private images bypass image optimization. */}
              <button type="button" className={styles.thumb} onClick={() => { setReceipt(""); setOpen(photo); }} aria-label={t.openLarger(DATE.format(new Date(photo.createdAt)), photo.garmentIds !== null ? worn(photo) : null)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.imageUrl} alt={t.thumbAlt(text.alt, photo.side === "back", DATE.format(new Date(photo.createdAt)))} loading="lazy" />
                {photo.side === "back" ? <span className={styles.side}>{t.back}</span> : null}
                {pieces(photo).length ? <WornLabel names={pieces(photo)} /> : null}
              </button>
              <div className={styles.meta}>
                <time dateTime={photo.createdAt}>{DATE.format(new Date(photo.createdAt))}</time>
                {confirming === photo.id ? (
                  <span className={styles.confirm}>
                    <span>{text.confirm}</span>
                    <button type="button" className={styles.danger} disabled={busy === photo.id} onClick={() => void remove(photo.id)}>{t.delete}</button>
                    <button type="button" disabled={busy === photo.id} onClick={() => setConfirming(null)}>{t.keep}</button>
                  </span>
                ) : (
                  <span className={styles.actions}>
                    {asModels?<Link href={`/model?photo=${encodeURIComponent(photo.id)}`} aria-label={`${assetsWords.use} · ${assetsWords.model}`} data-tip={assetsWords.use}><BodyIcon/></Link>:null}
                    <CollectionPicker mediaId={photo.id} />
                    {/* Labels float above the icons, so the row never shifts under the pointer. */}
                    <button type="button" aria-label={t.download} data-tip={t.download} onClick={() => void download(photo.id)}><DownloadIcon /></button>
                    <button type="button" aria-label={t.delete} data-tip={t.delete} onClick={() => setConfirming(photo.id)}><TrashIcon /></button>
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.empty}>
          <p>{category !== "all" ? tools.emptyCategory : text.empty}</p>
          <Link href={text.startHref} className={styles.start}>{text.start}</Link>
        </div>
      )}
      <dialog ref={viewer} className={styles.viewer} data-video={kind === "photo" || undefined} data-scene={(kind === "photo" && pro) || undefined} onCancel={() => close(false)} onClick={() => close(true)} aria-label={t.viewer}>
        {open ? (
          <>
            <figure className={styles.viewerFigure}>
              {/* The cross sits in the photo's own corner, next to what it closes. */}
              <span className={styles.viewerFrame}>
                {playing ? (
                  <video src={playing} className={styles.viewerVideo} autoPlay loop muted playsInline controls onClick={event => event.stopPropagation()} />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={open.imageUrl} alt={t.viewerAlt(text.alt, DATE.format(new Date(open.createdAt)))} />
                )}
                <button type="button" className={styles.viewerClose} aria-label={t.closeViewer} onClick={event => { event.stopPropagation(); close(event.detail > 0); }}><CloseIcon /></button>
              </span>
              {worn(open) ? <figcaption>{worn(open)}</figcaption> : null}
            </figure>
            <PhotoToolPanel key={open.id} photoId={open.id} imageUrl={open.imageUrl} onMade={(id, cost) => { setReceipt(cost === undefined ? "" : tools.settled(cost)); void showNew(id); }} />
            {receipt ? <p role="status" style={{ color: "#f7f4ee", fontSize: ".8rem" }}>{receipt}</p> : null}
            {!open.side ? <LookVideoPanel photoId={open.id} onPlay={setPlaying} /> : null}
            {!open.side && pro ? <ScenePanel photoId={open.id} points={pro.scenePoints} onMade={id => void showNew(id)} /> : null}
          </>
        ) : null}
      </dialog>
    </div>
  );
}

// The pieces over a photo on hover, in at most two lines: names that do not fit become "+N more".
// Measured on a hidden copy, again whenever the card's width changes; the whole list shows when the
// photo opens.
function WornLabel({ names }: { readonly names: readonly string[] }) {
  const t = useMessages().compose.savedPhotos;
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(names.length);
  const text = (count: number) => names.slice(0, count).join(" · ") + (count < names.length ? t.more(names.length - count) : "");
  useLayoutEffect(() => {
    const label = ref.current; const card = label?.parentElement;
    if (!label || !card) return;
    function fit() {
      const probe = label!.cloneNode() as HTMLSpanElement;
      // Unclamped, so its real height shows how many lines the text needs.
      probe.style.visibility = "hidden"; probe.style.display = "block"; probe.style.webkitLineClamp = "unset"; card!.appendChild(probe);
      const style = getComputedStyle(probe);
      const limit = 2 * parseFloat(style.lineHeight) + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + 1;
      let count = names.length;
      for (; count > 1; count -= 1) { probe.textContent = text(count); if (probe.offsetHeight <= limit) break; }
      probe.remove(); setShown(count);
    }
    fit();
    const observer = new ResizeObserver(fit); observer.observe(card);
    return () => observer.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names.join("\u0000")]);
  return <span ref={ref} className={styles.worn} aria-hidden="true">{text(shown)}</span>;
}
