"use client";

import { DatePicker, todayIso } from "@/components/date-picker/date-picker";
import { useCurrencySymbol } from "@/features/preferences/components/price-format";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createGarment, prepareGarmentPhotoProcessing } from "@/features/garments/actions/garment-actions";
import { GARMENT_CATEGORIES, GARMENT_SEASONS, MAX_PURCHASE_PRICE, keepsSize, ownBrands, subcategoriesOf } from "@/features/garments/constants";
import type { GarmentCategory } from "@/features/garments/types";
import { StyleSelect } from "@/features/garments/components/style-select";
import { collectionCode, MAX_STYLE_NUMBER_LENGTH, parseCollection } from "@/features/garments/collection";
import { BrandSelect, ColorSelect, MaterialSelect, SizeSelect } from "@/features/garments/components/brand-color-select";
import { PriceInput } from "@/components/price-input/price-input";
import { uploadGarmentPhoto, type UploadStage } from "@/features/media/client/upload-garment-photo";
import { checkPhoto, photoAdvice } from "@/features/media/client/photo-check";
import { SHAPE_NOTE_MAX_LENGTH } from "@/features/media/shape-note";
import { MeasureDiagram } from "@/features/garments/components/measure-diagram";
import { InfoTip } from "@/components/info-tip/info-tip";
import { sizeKindOf, drawingCutOf, type DrawingCut, parseMeasurements, SIZES_OF, type SizeKind, type MeasurementKey } from "@/features/garments/measurements";
import styles from "@/features/garments/components/garment-create-form.module.css";
import { ChevronIcon } from "@/components/icons/action-icons";
import { PhotoGuide } from "@/features/garments/components/photo-guide";
import { MorphSelect } from "@/components/morph-select/morph-select";
import { estimate, ProgressMeter, useTicker } from "@/components/progress/progress-meter";
import { useMessages } from "@/i18n/client";
import { garmentWords } from "@/features/garments/garment-words";

type Role = "front" | "back";

interface ChosenPhoto {
  readonly file: File;
  // Local object URL for the preview; revoked when replaced or when the form unmounts.
  readonly previewUrl: string;
}

// Each stage's share of a photo's progress bar and how long it usually takes. The server does not
// report progress while it removes the background, so the bar there is an estimate.
const STAGE_PROGRESS: Record<UploadStage, readonly [from: number, to: number, expectedMs: number]> = {
  preparing: [0, 10, 1500],
  uploading: [10, 30, 4000],
  processing: [30, 96, 45000],
};

type PhotoProgress = { readonly stage: UploadStage | "done"; readonly since: number };

function PhotoField({
  role,
  label,
  required,
  photo,
  disabled,
  onChange,
}: {
  readonly role: Role;
  readonly label: string;
  readonly required: boolean;
  readonly photo: ChosenPhoto | null;
  readonly disabled: boolean;
  readonly onChange: (file: File | null) => void;
}) {
  const preview = photo?.previewUrl ?? null;

  return (
    <label className={styles.photo} data-filled={Boolean(preview)}>
      {preview ? (
        // A local object URL preview; next/image cannot optimize blob: URLs.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" />
      ) : (
        <span className={styles.photoPlaceholder} aria-hidden="true">+</span>
      )}
      <span className={styles.photoLabel} data-required-mark={required || undefined}>
        {label}
      </span>
      <input
        type="file"
        name={`${role}Photo`}
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        required={required}
        disabled={disabled}
        onChange={(event) => onChange(event.target.files?.[0] ?? null)}
      />
    </label>
  );
}

// `ownBrands`: brands the member has written in before (the page reads them from their pieces). The
// form stays mounted between pieces, so a brand written in here joins the list for the next one.
// `firstPiece`: nothing of their own in the closet yet; the photo guide then opens by itself and says
// what the photos are for.
export function GarmentCreateForm({ ownBrands: initialBrands = [], firstPiece = false }: {
  readonly ownBrands?: readonly string[];
  readonly firstPiece?: boolean;
}) {
  const router = useRouter();
  const t = useMessages().closet.createForm;
  const g = garmentWords(useMessages().garment);
  const sizesText = useMessages().closet.sizes;
  const STAGE_LABELS: Record<UploadStage, string> = {
    preparing: t.stagePreparing,
    uploading: t.stageUploading,
    processing: t.stageProcessing,
  };
  const currencySymbol = useCurrencySymbol();
  // Style, colour, sizes and the like, folded: all optional (owner, 2026-12-11).
  const [moreOpen, setMoreOpen] = useState(false);
  const moreId = useId();
  const [brands, setBrands] = useState<readonly string[]>(initialBrands);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<GarmentCategory | "">("");
  // Bags, accessories (ADR 0047), bottoms and tops (ADR 0052) have kinds; the choice clears when the
  // category changes.
  const [subcategory, setSubcategory] = useState("");
  const kinds = subcategoriesOf(category);
  const [brand, setBrand] = useState("");
  const [color, setColor] = useState("");
  const [material, setMaterial] = useState("");
  // The size on its tag (ADR 0091).
  const [size, setSize] = useState("");
  const [season, setSeason] = useState("");
  // ADR 0048: what it cost (whole New Taiwan dollars) and up to three styles, both optional.
  const [price, setPrice] = useState("");
  // When it was bought (ADR 0099), optional; spending by month counts from it.
  const [purchasedOn, setPurchasedOn] = useState("");
  // For designer pieces (ADR 0113): the collection, read in any usual spelling, and the style number.
  const [collection, setCollection] = useState("");
  const [styleNumber, setStyleNumber] = useState("");
  const readAs = parseCollection(collection);
  const [pickedStyle, setPickedStyle] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Record<Role, ChosenPhoto | null>>({ front: null, back: null });
  const [advice, setAdvice] = useState<Record<Role, string | null>>({ front: null, back: null });
  // Optional, for unusual cuts the packshot could redraw as the common shape (ADR 0075).
  const [shapeNote, setShapeNote] = useState("");
  // Flat sizes (ADR 0052), typed here or later on the record. Only this kind's keys are sent.
  const [sizes, setSizes] = useState<Record<string, string>>({});
  const sizeKind = category ? sizeKindOf(category, subcategory || null) : null;
  // Bags keep no size (ADR 0091).
  const showsSize = !category || keepsSize(category);
  const photosRef = useRef(photos);
  // Kept after a partial failure so a retry uploads only what is missing.
  const [garmentId, setGarmentId] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<Record<Role, boolean>>({ front: false, back: false });
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Partial<Record<Role, PhotoProgress>>>({});
  const [startedAt, setStartedAt] = useState(0);
  const now = useTicker(busy);

  useEffect(() => {
    void prepareGarmentPhotoProcessing().catch(() => undefined);
  }, []);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => {
    for (const photo of Object.values(photosRef.current)) if (photo) URL.revokeObjectURL(photo.previewUrl);
  }, []);

  // Object URLs are created and revoked here, outside the state updater, so a re-run updater
  // (React Strict Mode) cannot leak or revoke the wrong URL.
  function choosePhoto(role: Role, file: File | null) {
    const previous = photos[role];
    if (previous) URL.revokeObjectURL(previous.previewUrl);
    const next = file ? { file, previewUrl: URL.createObjectURL(file) } : null;
    setPhotos((current) => ({ ...current, [role]: next }));
    // A dark or blurred photo cuts out badly: say so while another can still be taken (ADR 0099).
    setAdvice((current) => ({ ...current, [role]: null }));
    if (file) void checkPhoto(file).then((check) => setAdvice((current) => ({ ...current, [role]: photoAdvice(check) })));
  }

  function reset() {
    for (const photo of Object.values(photos)) if (photo) URL.revokeObjectURL(photo.previewUrl);
    setPhotos({ front: null, back: null });
    setAdvice({ front: null, back: null });
    setShapeNote("");
    setSizes({});
    setName("");
    setCategory("");
    setBrand("");
    setColor("");
    setMaterial("");
    setSize("");
    setSeason("");
    setPurchasedOn("");
    setMoreOpen(false);
    setGarmentId(null);
    setUploaded({ front: false, back: false });
    setStatus("");
    setError("");
    setBusy(false);
    setProgress({});
  }

  const tracked = Object.values(progress);
  const percent = tracked.length === 0
    ? estimate(0, 4, now - startedAt, 800)
    : tracked.reduce((sum, item) => {
      if (item.stage === "done") return sum + 100;
      const [from, to, expectedMs] = STAGE_PROGRESS[item.stage];
      return sum + estimate(from, to, Math.max(0, now - item.since), expectedMs);
    }, 0) / tracked.length;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // A photo is optional (owner, 2026-11-22): a piece can be written down now and photographed
    // later from its detail. A back photo still needs the front.
    if (photos.back && !photos.front && !uploaded.front) {
      setError(t.errorBackNeedsFront);
      return;
    }
    // The category list is not a native select, so the browser does not check it.
    if (!category) {
      setError(t.errorChooseCategory);
      return;
    }
    let measurements = null;
    if (sizeKind && !garmentId) {
      const allowed = new Set<string>([...SIZES_OF[sizeKind].required, ...SIZES_OF[sizeKind].optional]);
      const parsed = parseMeasurements(sizeKind, Object.fromEntries(Object.entries(sizes).filter(([key]) => allowed.has(key))), sizesText);
      if ("error" in parsed) {
        setError(parsed.error);
        // The sizes are in the folded part.
        setMoreOpen(true);
        return;
      }
      measurements = parsed.measurements;
    }
    setBusy(true);
    setError("");
    setStartedAt(Date.now());
    setProgress({});

    try {
      let id = garmentId;
      if (!id) {
        setStatus(t.savingDetails);
        const created = await createGarment({
          name, category, subcategory, brand, color, material, size, season, purchasePrice: price.trim(), purchasedOn, collection, styleNumber, styles: pickedStyle ? [pickedStyle] : [],
          measurements,
        });
        if (!created.ok) throw new Error(created.message);
        id = created.garmentId;
        setGarmentId(id);
        if (brand) setBrands((current) => ownBrands([...current, brand]));
      }

      // Front and back are processed side by side, which roughly halves the wait for two photos.
      const stages: Partial<Record<Role, string>> = {};
      const showStages = () => setStatus(
        (["front", "back"] as const)
          .filter((role) => stages[role])
          .map((role) => `${role === "front" ? t.front : t.back} · ${stages[role]}`)
          .join("  ·  "),
      );
      const garment = id;
      await Promise.all((["front", "back"] as const).map(async (role) => {
        const file = photos[role]?.file;
        if (!file || uploaded[role]) return;
        setProgress((current) => ({ ...current, [role]: { stage: "preparing", since: Date.now() } }));
        await uploadGarmentPhoto(garment, role, file, (stage) => {
          stages[role] = STAGE_LABELS[stage];
          showStages();
          setProgress((current) => ({ ...current, [role]: { stage, since: Date.now() } }));
        }, shapeNote);
        stages[role] = t.done;
        showStages();
        setProgress((current) => ({ ...current, [role]: { stage: "done", since: Date.now() } }));
        setUploaded((current) => ({ ...current, [role]: true }));
      }));

      // The page stays mounted when hidden (cacheComponents), so it starts empty for the next piece.
      reset();
      router.push(`/closet?item=${encodeURIComponent(id)}`);
      router.refresh();
    } catch (caught) {
      setStatus("");
      setError(caught instanceof Error && caught.message ? caught.message : t.errorGeneric);
      setBusy(false);
    }
  }

  const detailsLocked = busy || garmentId !== null;

  return (
    <form className={styles.form} onSubmit={submit}>
      <header className={styles.header}>
        <h1>{t.title}</h1>
      </header>

      <section className={styles.section} aria-labelledby={`${moreId}-photos`}>
      <div className={styles.sectionHead}>
        <h2 id={`${moreId}-photos`}>{t.photosTitle}</h2>
        <PhotoGuide openFirst={firstPiece} />
      </div>
      <div className={styles.photos}>
        <PhotoField
          role="front"
          label={t.frontPhoto}
          required={false}
          photo={photos.front}
          disabled={busy || uploaded.front}
          onChange={(file) => choosePhoto("front", file)}
        />
        <PhotoField
          role="back"
          label={t.backPhoto}
          required={false}
          photo={photos.back}
          disabled={busy || uploaded.back}
          onChange={(file) => choosePhoto("back", file)}
        />
      </div>
      {advice.front || advice.back ? (
        <p className={styles.photoAdvice} role="status">
          {t.adviceLine(advice.front, advice.back)}
        </p>
      ) : null}
      </section>

      <section className={styles.section} aria-labelledby={`${moreId}-basics`}>
      <div className={styles.sectionHead}><h2 id={`${moreId}-basics`}>{t.basicsTitle}</h2></div>
      <div className={styles.fields}>
        <label className={`${styles.field} ${styles.wide}`}>
          <span data-required-mark>{t.name}</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={120}
            required
            disabled={detailsLocked}
            autoComplete="off"
          />
        </label>
        <label className={`${styles.field} ${kinds.length > 0 ? "" : styles.wide}`}>
          <span data-required-mark>{t.category}</span>
          <MorphSelect
            className={styles.select}
            required
            placeholder={t.chooseCategory}
            value={category}
            options={GARMENT_CATEGORIES.map((value) => ({ value, label: g.category(value) }))}
            onChange={(value) => {
              // A shoe's EU size and a garment's M do not carry over to each other, nor to a bag.
              if ((value === "footwear") !== (category === "footwear") || !keepsSize(value)) setSize("");
              setCategory(value as GarmentCategory);
              setSubcategory("");
            }}
            disabled={detailsLocked}
          />
        </label>
        {kinds.length > 0 ? (
          <label className={styles.field}>
            <span><InfoTip title={t.kind}>{t.kindHint}</InfoTip></span>
            <MorphSelect
              className={styles.select}
              value={subcategory}
              options={[{ value: "", label: g.noKind(category) ?? "—" }, ...kinds.map((value) => ({ value, label: g.kind(category, value) }))]}
              onChange={setSubcategory}
              disabled={detailsLocked}
            />
          </label>
        ) : null}
        {/* Brand across the form when Size and Price share the next row, so no field is left alone. */}
        <label className={`${styles.field} ${showsSize ? styles.wide : ""}`}>
          <span>{t.brand}</span>
          <BrandSelect className={styles.select} more={brands} value={brand || null} onChange={(next) => setBrand(next ?? "")} disabled={detailsLocked} />
        </label>
        {showsSize ? (
          <label className={styles.field}>
            <span><InfoTip title={t.size}>{t.sizeHint(category === "footwear")}</InfoTip></span>
            <SizeSelect className={styles.select} category={category} value={size || null} onChange={(next) => setSize(next ?? "")} disabled={detailsLocked} />
          </label>
        ) : null}
        {/* Price beside Size, both from the tag (owner, 2026-11-19); a bag's beside Brand. */}
        <label className={styles.field}>
          <span><InfoTip title={t.price}>{t.priceHint(currencySymbol)}</InfoTip></span>
          <PriceInput
            className={styles.priceField}
            value={price}
            onChange={setPrice}
            max={MAX_PURCHASE_PRICE}
            placeholder="6000"
            disabled={detailsLocked}
          />
        </label>
      </div>
      </section>

      <section className={styles.section} aria-labelledby={`${moreId}-title`}>
      <div className={styles.sectionHead}>
        <h2 id={`${moreId}-title`}>
          <InfoTip title={t.moreTitle} shown={
            <button type="button" className={styles.moreToggle} aria-expanded={moreOpen} aria-controls={moreId} onClick={() => setMoreOpen((open) => !open)}>
              {t.moreTitle}<ChevronIcon />
            </button>
          }>{t.moreHint}</InfoTip>
        </h2>
      </div>
      <div id={moreId} className={styles.fold} data-open={moreOpen || undefined} inert={!moreOpen}>
      <div>
      <div className={styles.fields}>
        <label className={styles.field}>
          <span>{t.style}</span>
          <StyleSelect className={styles.select} value={pickedStyle} onChange={setPickedStyle} disabled={detailsLocked} />
        </label>
        <label className={styles.field}>
          <span>{t.color}</span>
          <ColorSelect className={styles.select} value={color || null} onChange={(next) => setColor(next ?? "")} disabled={detailsLocked} />
        </label>
        <label className={styles.field}>
          <span>{t.material}</span>
          <MaterialSelect className={styles.select} value={material || null} onChange={(next) => setMaterial(next ?? "")} disabled={detailsLocked} />
        </label>
        <label className={styles.field}>
          <span>{t.season}</span>
          <MorphSelect
            className={styles.select}
            value={season}
            options={[{ value: "", label: "—" }, ...GARMENT_SEASONS.map((value) => ({ value, label: g.season(value) }))]}
            onChange={setSeason}
            disabled={detailsLocked}
          />
        </label>
        <label className={styles.field}>
          <span><InfoTip title={t.styleNumber}>{t.styleNumberHint}</InfoTip></span>
          <input value={styleNumber} onChange={(event) => setStyleNumber(event.target.value)} maxLength={MAX_STYLE_NUMBER_LENGTH} autoComplete="off" spellCheck={false} disabled={detailsLocked} />
        </label>
        <label className={styles.field}>
          <span><InfoTip title={t.collection}>{t.collectionHint}</InfoTip></span>
          <span className={styles.readField}>
            <input value={collection} onChange={(event) => setCollection(event.target.value)} maxLength={40} placeholder="SS26" autoComplete="off" spellCheck={false} disabled={detailsLocked}
              onBlur={() => { if (readAs) setCollection(collectionCode(readAs)); }} />
            {collection.trim() ? <output>{readAs ? g.collection(readAs) : t.collectionExample}</output> : null}
          </span>
        </label>
        <div className={styles.field}>
          <span><InfoTip title={t.boughtOn}>{t.boughtHint}</InfoTip></span>
          <DatePicker label={t.boughtOn} value={purchasedOn} max={todayIso()} onChange={setPurchasedOn} disabled={detailsLocked} />
        </div>
      </div>

      {/* The two optional extras together, under the details. */}
      <div className={styles.extras}>
        {sizeKind ? (
          <SizesFields kind={sizeKind} shirt={category === "tops"} cut={drawingCutOf(subcategory)} values={sizes} onChange={setSizes} disabled={detailsLocked} />
        ) : null}
        {/* Closed by default: most pieces need no note. */}
        <details className={styles.shapeNote}>
          <summary><InfoTip title={t.addShapeNote} shown={<span className={styles.foldName}>{t.addShapeNote}<ChevronIcon /></span>}>{t.shapeNoteFor}</InfoTip></summary>
          <label className={styles.field}>
            <span><InfoTip title={t.shapeNote}>{t.shapeNoteHint}</InfoTip></span>
            <textarea
              value={shapeNote}
              onChange={(event) => setShapeNote(event.target.value)}
              maxLength={SHAPE_NOTE_MAX_LENGTH}
              rows={3}
              disabled={busy}
              placeholder={t.shapeNotePlaceholder}
            />
          </label>
        </details>
      </div>
      </div>
      </div>
      </section>

      <div className={styles.actions}>
        <button className={styles.submit} type="submit" disabled={busy}>
          {busy ? t.adding : garmentId ? t.retry : t.submit}
        </button>
        <Link className={styles.cancel} href="/closet">{t.cancel}</Link>
      </div>
      {busy ? <ProgressMeter value={percent} detail={status || t.starting} /> : null}
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
    </form>
  );
}

// The piece's flat sizes, closed by default (ADR 0052): the two the size-based try-on needs first,
// the rest below. Any left empty can be added later on the piece's record.
function SizesFields({ kind, shirt, cut, values, onChange, disabled }: {
  readonly kind: SizeKind;
  readonly shirt: boolean;
  readonly cut: DrawingCut | null;
  readonly values: Record<string, string>;
  readonly onChange: (next: Record<string, string>) => void;
  readonly disabled: boolean;
}) {
  const t = useMessages().closet.createForm;
  const sizesText = useMessages().closet.sizes;
  const unit = useMessages().compose.bodyPanel.unit;
  const { required, optional } = SIZES_OF[kind];
  // The size being typed or pointed at, drawn dark on the diagram.
  const [active, setActive] = useState<MeasurementKey | null>(null);
  const [hovered, setHovered] = useState<MeasurementKey | null>(null);
  const idBase = useId();
  const fieldId = (key: MeasurementKey) => `${idBase}-size-${key}`;
  const field = (key: MeasurementKey) => (
    <label key={key} className={styles.field} onPointerEnter={() => setHovered(key)} onPointerLeave={() => setHovered(null)}>
      <span>
        <InfoTip title={sizesText.names[key].label} buttonLabel={sizesText.howToMeasure(sizesText.names[key].label)}>{sizesText.names[key].description}</InfoTip>
      </span>
      <input
        type="text"
        inputMode="decimal"
        value={values[key] ?? ""}
        onChange={(event) => onChange({ ...values, [key]: event.target.value })}
        onFocus={() => setActive(key)}
        onBlur={() => setActive((current) => (current === key ? null : current))}
        id={fieldId(key)}
        aria-label={sizesText.inCm(sizesText.names[key].label)}
        placeholder={unit}
        disabled={disabled}
        autoComplete="off"
      />
    </label>
  );
  return (
    <details className={`${styles.shapeNote} ${styles.sizes}`}>
      <summary><InfoTip title={t.addSizes} shown={<span className={styles.foldName}>{t.addSizes}<ChevronIcon /></span>}>{t.addSizesHint}</InfoTip></summary>
      <div className={styles.sizesWithDiagram}>
        <MeasureDiagram kind={kind} shirt={shirt} cut={cut} active={active ?? hovered} values={values} fieldId={fieldId} />
        <div className={styles.fields}>
          {[...required, ...optional].map(field)}
        </div>
      </div>
      {kind === "trousers" || kind === "shorts" ? <p className={styles.sizesNote}>{t.totalOrRise}</p> : null}
    </details>
  );
}
