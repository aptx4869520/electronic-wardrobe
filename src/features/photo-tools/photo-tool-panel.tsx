"use client";
import Link from "next/link";
import { InfoTip } from "@/components/info-tip/info-tip";
import { BookmarkIcon } from "@/components/icons/action-icons";
import { useEffect, useRef, useState } from "react";
import { clearFlag, flagFields, requireFilled } from "@/components/required-field/required-field";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { useLocale } from "@/i18n/client";
import { startPhotoTool, advancePhotoTool, photoToolAllowance } from "./actions";
import { preparePhoto } from "@/features/media/client/prepare-photo";
import { keepLibraryAsset, listLibraryAssets } from "@/features/library-assets/actions";
import { LibraryPicker, assetLabel } from "@/features/library-assets/library-picker";
import { assetWords } from "@/features/library-assets/words";
import type { LibraryAsset } from "@/features/library-assets/types";
import { useSearchParams } from "next/navigation";
import { RATIOS, TOOL_KINDS, TOOL_COST, usesAgent, toolCost, type ToolKind, type ToolRequest, type ToolResult } from "./options";
import { photoToolWords } from "./words";
import type { Crop } from "./crop-box";
import { Segments } from "./segments";
import { RunButton, StudioSide } from "./studio-side";
import bench from "./studio-bench.module.css";
import styles from "./photo-tools.module.css";

const QUALITIES = ["1k", "2k"] as const;

export function ToolIcon({ kind }: { readonly kind: ToolKind | "video" | "upload" | "close" }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === "model-create" ? <><circle cx="10" cy="7" r="3"/><path d="M3 21v-3a7 7 0 0 1 14 0v3M19 3v6M16 6h6"/></>
      : kind === "model-swap" ? <><path d="M4 5h14l-3-3M20 19H6l3 3M3 8v7M21 9v7"/><circle cx="12" cy="9" r="2.5"/><path d="M7 17a5 5 0 0 1 10 0"/></>
      : kind === "face-swap" ? <><path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5"/><ellipse cx="12" cy="11" rx="4" ry="5"/><path d="M10 13q2 2 4 0"/></>
      : kind === "packshot" ? <><path d="M6 20v-9a6 6 0 0 1 12 0v9l-3-2-3 2-3-2-3 2Z"/><path d="M10 10h.01M14 10h.01M20 3v4M18 5h4"/></>
      : kind === "background-remove" ? <><path d="m4 14 9-10a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-8 8H9l-5-5v-1ZM9 9l8 8M14 20h7"/></>
      : kind === "video" ? <><rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 10 6-4v12l-6-4"/></>
      : kind === "edit" ? <><path d="m5 19 9-9 3 3-9 9H5v-3ZM15 3v4M13 5h4M20 8v4M18 10h4" /></>
      : kind === "crop" ? <><path d="M6 3v15h15M3 6h15v15" /></>
      : kind === "reframe" ? <><path d="M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6M8 8h8v8H8z" /></>
      : kind === "upscale" ? <><path d="M8 3H3v5M16 21h5v-5M3 3l6 6M21 21l-6-6M14 3h7v7M21 3l-9 9" /></>
      : kind === "upload" ? <><path d="M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6" /></>
      : <path d="m6 14 6-6 6 6" />}
  </svg>;
}
// With `initialKind` it is the Studio's right column for that one tool; without, the row of tools under an
// open photo in the Library. In the Studio the crop is set on the picture (`crop`), and `needPhoto` points
// at the empty frame when the button is pressed before a photo is chosen.
export function PhotoToolPanel({ photoId, imageUrl, initialKind = null, onMade, crop: placed, onCrop, needPhoto }: { readonly photoId: string | null; readonly imageUrl: string; readonly initialKind?: ToolKind | null; readonly onMade: (id: string, cost?: number) => void; readonly crop?: Crop; readonly onCrop?: (crop: Crop) => void; readonly needPhoto?: () => void }) {
  const locale=useLocale(),t = photoToolWords(locale),assetsWords=assetWords(locale),params=useSearchParams();
  const [kind, setKind] = useState<ToolKind | null>(initialKind);
  const [allowed, setAllowed] = useState<{ allowed: boolean; charged: boolean } | null>(null);
  const [reference, setReference] = useState<{id: string; url: string} | null>(null);
  const referenceField = useRef<HTMLDivElement>(null);
  useEffect(() => { if (reference && referenceField.current) clearFlag(referenceField.current); }, [reference]);
  const [referenceBusy, setReferenceBusy] = useState(false);
  const referenceInput = useRef<HTMLInputElement>(null);
  const [background,setBackground]=useState<LibraryAsset|null>(null);
  const initialReference=params.get("reference"),initialBackground=params.get("background");
  useEffect(()=>{let live=true;if(initialReference)void listLibraryAssets(["face"]).then(items=>{const item=items?.find(a=>a.id===initialReference);if(live&&item)setReference({id:item.id,url:item.imageUrl});});return()=>{live=false;};},[initialReference]);
  useEffect(()=>{let live=true;if(initialBackground)void listLibraryAssets(["scene"]).then(items=>{const item=items?.find(a=>a.id===initialBackground);if(live&&item)setBackground(item);});return()=>{live=false;};},[initialBackground]);
  const [prompt, setPrompt] = useState(""); const [ownRatio, setOwnRatio] = useState<typeof RATIOS[number]>("3:4");
  const [resolution, setResolution] = useState<"1k" | "2k">("1k"); const [ownX, setX] = useState(50); const [ownY, setY] = useState(50);
  const cropping = kind === "crop" ? placed : undefined;
  const ratio = cropping?.ratio ?? ownRatio, x = cropping?.x ?? ownX, y = cropping?.y ?? ownY;
  const setRatio = (next: typeof RATIOS[number]) => cropping ? onCrop?.({ ...cropping, ratio: next }) : setOwnRatio(next);
  // The job being made and where its ID is kept: another photo can be chosen while it runs.
  const [making, setMaking] = useState<{ readonly id: string; readonly key: string } | null>(null); const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false); const locked = useRef(false); const made = useRef(onMade);
  useEffect(() => { made.current = onMade; }, [onMade]);
  const resumeKey = `ordrobe:photo-tool:${photoId ?? (initialKind && initialKind !== "model-create" ? "none" : null)}`;
  // The settings stay when the photo changes; what belongs to the photo before does not.
  const [forPhoto, setForPhoto] = useState(photoId);
  if (forPhoto !== photoId) { setForPhoto(photoId); setMaking(null); setMessage(""); }
  useEffect(() => {
    let live = true; void photoToolAllowance().then(value => {
      if (!live) return; setAllowed(value);
      try { const id = localStorage.getItem(resumeKey); if (id) setMaking({ id, key: resumeKey }); } catch { /* optional */ }
    });
    return () => { live = false; };
  }, [resumeKey]);
  function accept(result: ToolResult | null, key = resumeKey) {
    if (!result || result.status === "processing") return;
    setMaking(null); try { localStorage.removeItem(key); } catch { /* optional */ }
    if (result.status === "ready") {
      if (!initialKind) setKind(null);
      setMessage(result.cost !== undefined ? t.settled(result.cost) : ""); made.current(result.id, result.cost);
    } else if (result.status === "points-short") setMessage(t.short(result.cost, result.balance));
    else setMessage(result.status === "failed" ? t.failed : result.status === "invalid-input" ? t.invalid : result.status === "not-allowed" ? t.pro : t.unavailable);
  }
  useEffect(() => {
    if (!making) return;
    let live = true; let checking = false;
    const poll = async () => { if (checking) return; checking = true; try { const next = await advancePhotoTool(making.id); if (live) accept(next, making.key); } finally { checking = false; } };
    void poll(); const timer = setInterval(() => void poll(), 4000);
    return () => { live = false; clearInterval(timer); };
    // The callback uses this photo's labels and storage key; restarting on id change prevents stale opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [making, resumeKey]);
  const request: ToolRequest | null = kind === "edit" ? { kind, prompt, resolution } : kind === "crop" ? { kind, ratio, x, y } : kind === "reframe" ? { kind, ratio, resolution } : kind === "model-create" ? { kind, prompt, ratio, resolution, ...(background ? {backgroundId:background.id} : {}), ...(reference ? {referenceId: reference.id} : {}) }
    : kind === "model-swap" ? { kind, prompt, resolution, ...(reference ? {referenceId: reference.id} : {}) }
    : kind === "face-swap" ? reference ? { kind, referenceId: reference.id } : null
    : kind === "upscale" || kind === "packshot" || kind === "background-remove" ? { kind } : null;
  const cost = request ? toolCost(request) : kind === "face-swap" ? TOOL_COST["face-swap"] : 0;
  async function chooseReference(file: File) {
    if (locked.current) return;
    locked.current = true; setReferenceBusy(true); setMessage("");
    try {
      const blob = await preparePhoto(file, {background: "#ffffff"});
      const form = new FormData(); form.set("photo", blob, "reference.jpg"); form.set("kind","face");
      const result = await keepLibraryAsset(form);
      if (!result) throw new Error("Upload unavailable");
      setReference({id: result.id, url: result.imageUrl});
    } catch { setMessage(t.invalid); }
    finally { locked.current = false; setReferenceBusy(false); }
  }
  async function make() {
    if (!request || locked.current || making) return;
    locked.current = true; setSending(true); setMessage("");
    try {
      const next = await startPhotoTool(photoId, request);
      if (next.status === "processing") { setMaking({ id: next.id, key: resumeKey }); try { localStorage.setItem(resumeKey, next.id); } catch { /* optional */ } }
      else accept(next);
    } catch { setMessage(t.unavailable); }
    finally { locked.current = false; setSending(false); }
  }
  const describes = kind === "edit" || kind === "model-create" || kind === "model-swap";
  const promptField = describes ? <label className={styles.field}><span data-required-mark>{kind === "model-create" ? t.modelPrompt : kind === "model-swap" ? t.swapPrompt : t.prompt}</span><textarea value={prompt} required minLength={3} maxLength={1000} rows={3} onChange={event => setPrompt(event.target.value)} /></label> : null;
  const ratioField = kind === "crop" || kind === "reframe" || kind === "model-create" ? <Segments label={t.ratio} value={ratio} options={RATIOS} onChange={setRatio} /> : null;
  const qualityField = describes || kind === "reframe" ? <Segments label={t.resolution} value={resolution} options={QUALITIES} onChange={setResolution} /> : null;
  const referenceFields = kind === "model-create" || kind === "model-swap" || kind === "face-swap" ? <div ref={referenceField} className={styles.field} data-flag tabIndex={-1}>
    <span><InfoTip title={t.reference} required={kind === "face-swap"}>{t.referenceHint}</InfoTip></span>
    <div className={styles.referenceRow}>
      {reference ? <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={reference.url} alt={t.reference} /><button type="button" className={styles.tool} disabled={referenceBusy || sending} onClick={() => setReference(null)}>{t.removeReference}</button></> : null}
      <button type="button" className={`${styles.tool} ${reveal.reveal}`} aria-label={t.reference} disabled={referenceBusy || sending || !allowed?.allowed} onClick={() => referenceInput.current?.click()}><ToolIcon kind="upload"/><span className={`${reveal.label} ${reveal.labelAfter}`}>{t.choose}</span></button>
      <LibraryPicker kinds={["face"]} disabled={referenceBusy||sending||!allowed?.allowed} onSelect={asset=>setReference({id:asset.id,url:asset.imageUrl})}/>
      <input ref={referenceInput} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void chooseReference(file); }}/>
    </div>
  </div> : null;
  const backgroundField = kind === "model-create" ? <div className={styles.field}><span>{assetsWords.background}</span><div className={styles.referenceRow}>
    {background ? <>{/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={background.imageUrl} alt={assetLabel(background,assetsWords)}/><span>{assetLabel(background,assetsWords)}</span><button type="button" className={styles.tool} onClick={()=>setBackground(null)}>{assetsWords.remove}</button></> : <span>{assetsWords.none}</span>}
    <LibraryPicker kinds={["scene"]} disabled={sending||!allowed?.allowed} label={assetsWords.scenes} onSelect={setBackground}/>
  </div></div> : null;
  const said = message ? <p className={styles.note} role="status">{message} <Link href="/plans">{t.getPoints}</Link></p> : null;

  // What the tool does, behind its name; what it costs stays on the page.
  const toolHint = kind === "model-create" ? t.createHint : kind === "face-swap" ? t.faceHint : kind === "packshot" ? t.packshotHint
    : kind === "background-remove" ? t.backgroundHint : kind === "crop" ? t.cropHint : null;

  function press(within: Element | null | undefined) {
    const filled = requireFilled(within);
    if (needPhoto) { needPhoto(); return; }
    if (!filled) return;
    if (kind === "face-swap" && !reference) { if (referenceField.current) flagFields([referenceField.current]); return; }
    void make();
  }

  if (initialKind && kind) return <StudioSide title={t[kind]} about={t.about[kind]} foot={<>
    {said}
    {allowed && !allowed.allowed ? <p>{t.pro}</p> : null}
    <RunButton label={t.run[kind]} price={!cost || allowed?.charged === false ? t.free : usesAgent(kind) ? t.upTo(cost) : t.points(cost)}
      disabled={!allowed || sending || !!making || referenceBusy || (kind !== "crop" && !allowed.allowed)} onClick={button => press(button.closest("section"))} />
    <p className={bench.kept}>{kind === "model-create" ? t.madeIn : t.keptIn}<Link href="/photos">{t.library}</Link></p>
  </>}>
    {making ? <p role="status">{t.making}</p> : <>{promptField}{ratioField}{qualityField}{referenceFields}{backgroundField}{usesAgent(kind) && allowed?.charged !== false ? <p>{t.upToHint}</p> : null}</>}
  </StudioSide>;

  return <section className={styles.panel} onClick={event => event.stopPropagation()} aria-label={t.tools}>
    <div className={styles.toolbar}>
      {TOOL_KINDS.filter(value => value === "model-create" || !!photoId).map(value => <button key={value} type="button" className={`${styles.tool} ${reveal.reveal}`} aria-label={t[value]} aria-pressed={kind === value} disabled={sending || !!making} onClick={() => { setKind(kind === value ? null : value); setMessage(""); }}>
        <span className={reveal.label}>{t[value]}</span><ToolIcon kind={value} />
      </button>)}
    </div>
    {making ? <p className={styles.note} role="status">{t.making}</p> : kind ? <div className={styles.settings}>
      <div className={styles.settingsHead}><strong>{toolHint ? <InfoTip title={t[kind]}>{toolHint}</InfoTip> : t[kind]}</strong><button type="button" className={`${styles.tool} ${reveal.reveal}`} onClick={() => setKind(null)}><span className={reveal.label}>{t.close}</span><ToolIcon kind="close" /></button></div>
      {promptField}{ratioField}{referenceFields}
      {backgroundField}
      {kind === "crop" ? <>
        <div className={styles.cropPreview} style={{ aspectRatio: ratio.replace(":", "/") }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl} alt={t.source} style={{ objectPosition: `${x}% ${y}%` }} />
        </div>
        <label className={styles.field}>{t.x}<input type="range" min={0} max={100} value={x} onChange={event => setX(Number(event.target.value))} /></label>
        <label className={styles.field}>{t.y}<input type="range" min={0} max={100} value={y} onChange={event => setY(Number(event.target.value))} /></label>
      </> : usesAgent(kind) ? <p className={styles.note}>{kind === "upscale" ? t.upscaleHint : t.agentHint}</p> : qualityField}
      <p className={styles.note}>{t.original}</p>
      {kind !== "crop" && allowed && !allowed.allowed ? <p className={styles.note}>{t.pro}</p> : null}
      <div className={styles.submitRow}><span className={styles.price}>{!cost || allowed?.charged === false ? t.free : usesAgent(kind) ? t.reserve(cost) : t.points(cost)}</span><button type="button" className={`${styles.primary} ${reveal.reveal}`} disabled={!request || !allowed || sending || referenceBusy || (kind !== "crop" && !allowed.allowed)} onClick={event => press(event.currentTarget.closest("section"))}><span className={reveal.label}>{t.make}</span><BookmarkIcon /></button></div>
    </div> : null}
    {said}
  </section>;
}
