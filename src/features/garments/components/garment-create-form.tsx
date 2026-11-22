"use client";

import { DatePicker, todayIso } from "@/components/date-picker/date-picker";
import { useCurrencySymbol } from "@/features/preferences/components/price-format";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createGarment, prepareGarmentPhotoProcessing } from "@/features/garments/actions/garment-actions";
import { GARMENT_CATEGORIES, GARMENT_SEASONS, MAX_PURCHASE_PRICE, SEASON_LABELS, keepsSize, noKindLabel, subcategoryLabel, ownBrands, subcategoriesOf } from "@/features/garments/constants";
import { GARMENT_FILTER_LABELS } from "@/features/garments/filter";
import type { GarmentCategory } from "@/features/garments/types";
import { StyleSelect } from "@/features/garments/components/style-select";
import { BrandSelect, ColorSelect, MaterialSelect, SizeSelect } from "@/features/garments/components/brand-color-select";
import { PriceInput } from "@/components/price-input/price-input";
import { uploadGarmentPhoto, type UploadStage } from "@/features/media/client/upload-garment-photo";
import { checkPhoto, photoAdvice } from "@/features/media/client/photo-check";
import { SHAPE_NOTE_MAX_LENGTH } from "@/features/media/shape-note";
import { MeasureDiagram } from "@/features/garments/components/measure-diagram";
import { SizeTip } from "@/features/garments/components/size-tip";
import { sizeKindOf, drawingCutOf, type DrawingCut, parseMeasurements, MEASUREMENT_FIELDS, SIZES_OF, type SizeKind, type MeasurementKey } from "@/features/garments/measurements";
import styles from "@/features/garments/components/garment-create-form.module.css";
import { PhotoGuideExample } from "@/features/garments/components/photo-guide-example";
import { MorphSelect } from "@/components/morph-select/morph-select";
import { estimate, ProgressMeter, useTicker } from "@/components/progress/progress-meter";

type Role = "front" | "back";

interface ChosenPhoto {
  readonly file: File;
  // Local object URL for the preview; revoked when replaced or when the form unmounts.
  readonly previewUrl: string;
}

const STAGE_LABELS: Record<UploadStage, string> = {
  preparing: "Preparing",
  uploading: "Uploading",
  processing: "Preparing your piece",
};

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
      <span className={styles.photoLabel}>
        {label}
        {required ? null : <small> (optional)</small>}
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
export function GarmentCreateForm({ ownBrands: initialBrands = [] }: { readonly ownBrands?: readonly string[] }) {
  const router = useRouter();
  const currencySymbol = useCurrencySymbol();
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
      setError("Add the front photo too, or remove the back one.");
      return;
    }
    // The category list is not a native select, so the browser does not check it.
    if (!category) {
      setError("Choose a category.");
      return;
    }
    let measurements = null;
    if (sizeKind && !garmentId) {
      const allowed = new Set<string>([...SIZES_OF[sizeKind].required, ...SIZES_OF[sizeKind].optional]);
      const parsed = parseMeasurements(sizeKind, Object.fromEntries(Object.entries(sizes).filter(([key]) => allowed.has(key))));
      if ("error" in parsed) {
        setError(parsed.error);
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
        setStatus("Saving details");
        const created = await createGarment({
          name, category, subcategory, brand, color, material, size, season, purchasePrice: price.trim(), purchasedOn, styles: pickedStyle ? [pickedStyle] : [],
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
          .map((role) => `${role === "front" ? "Front" : "Back"} · ${stages[role]}`)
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
        stages[role] = "Done";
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
      setError(caught instanceof Error && caught.message ? caught.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  const detailsLocked = busy || garmentId !== null;

  return (
    <form className={styles.form} onSubmit={submit}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>New piece</p>
        <h1>Add to your wardrobe</h1>
        <p>
          Write the piece down, and add a photo of the front now or later from the piece itself. With
          a photo it is prepared automatically so it can stand in your closet and turn around in 3D.
        </p>
      </header>

      <section className={styles.guide} aria-labelledby="photo-guide-title">
        <h2 id="photo-guide-title">How to photograph a piece</h2>
        <ul>
          <li>
            <strong>Lay it flat if you can.</strong><PhotoGuideExample kind="flat" /> A bed, table, or clean floor gives the cleanest
            result. Hanging it on a wall also works: hangers, clips, and hooks are removed
            automatically, but a clip that covers the fabric can leave a small gap.
          </li>
          <li>
            <strong>Front facing up, smoothed out.</strong><PhotoGuideExample kind="straight" /> Spread the sleeves and legs straight, with
            nothing folded under or shot at an angle. Try it on dresses the mannequin from this photo,
            so a folded or crumpled piece comes out the wrong shape.
          </li>
          <li><strong>Keep the whole piece in the frame.</strong><PhotoGuideExample kind="frame" /> Nothing cut off at the edges, no close-ups.</li>
          <li>
            <strong>Use a plain background that contrasts with it.</strong><PhotoGuideExample kind="contrast" /> Dark clothes on a light
            surface, light clothes on a dark one. Avoid patterned bedding or busy walls.
          </li>
          <li><strong>Shoot straight on in soft daylight.</strong><PhotoGuideExample kind="light" /> Avoid flash and strong shadows.</li>
          <li><strong>One piece per photo.</strong><PhotoGuideExample kind="sides" /> For the back, turn the same piece over and shoot again from the same spot.</li>
          <li>Without a back photo, the 360° view shows the front on both sides.</li>
        </ul>
      </section>

      <div className={styles.photos}>
        <PhotoField
          role="front"
          label="Front photo"
          required={false}
          photo={photos.front}
          disabled={busy || uploaded.front}
          onChange={(file) => choosePhoto("front", file)}
        />
        <PhotoField
          role="back"
          label="Back photo"
          required={false}
          photo={photos.back}
          disabled={busy || uploaded.back}
          onChange={(file) => choosePhoto("back", file)}
        />
      </div>
      {advice.front || advice.back ? (
        <p className={styles.photoAdvice} role="status">
          {[advice.front ? `Front: ${advice.front}` : null, advice.back ? `Back: ${advice.back}` : null].filter(Boolean).join(" ")}
        </p>
      ) : null}

      <div className={styles.fields}>
        <label className={`${styles.field} ${styles.wide}`}>
          <span>Name</span>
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
          <span>Category</span>
          <MorphSelect
            className={styles.select}
            value={category}
            options={GARMENT_CATEGORIES.map((value) => ({ value, label: GARMENT_FILTER_LABELS[value] }))}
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
            <span>Kind <small>(optional · how it is worn on the model)</small></span>
            <MorphSelect
              className={styles.select}
              value={subcategory}
              options={[{ value: "", label: noKindLabel(category) ?? "—" }, ...kinds.map((value) => ({ value, label: subcategoryLabel(category, value) }))]}
              onChange={setSubcategory}
              disabled={detailsLocked}
            />
          </label>
        ) : null}
        {/* Brand across the form when Size and Price share the next row, so no field is left alone. */}
        <label className={`${styles.field} ${showsSize ? styles.wide : ""}`}>
          <span>Brand <small>(optional)</small></span>
          <BrandSelect className={styles.select} more={brands} value={brand || null} onChange={(next) => setBrand(next ?? "")} disabled={detailsLocked} />
        </label>
        {showsSize ? (
          <label className={styles.field}>
            <span>Size <small>(optional · as on the tag{category === "footwear" ? ", EU" : ""})</small></span>
            <SizeSelect className={styles.select} category={category} value={size || null} onChange={(next) => setSize(next ?? "")} disabled={detailsLocked} />
          </label>
        ) : null}
        {/* Price beside Size, both from the tag (owner, 2026-11-19); a bag's beside Brand. */}
        <label className={styles.field}>
          <span>Price <small>(optional · {currencySymbol}, for cost per wear)</small></span>
          <PriceInput
            className={styles.priceField}
            value={price}
            onChange={setPrice}
            max={MAX_PURCHASE_PRICE}
            placeholder="6000"
            disabled={detailsLocked}
          />
        </label>
        <div className={styles.field}>
          <span>Bought on <small>(optional · for spending by month)</small></span>
          <DatePicker label="Bought on" value={purchasedOn} max={todayIso()} onChange={setPurchasedOn} disabled={detailsLocked} />
        </div>
        <label className={styles.field}>
          <span>Color <small>(optional)</small></span>
          <ColorSelect className={styles.select} value={color || null} onChange={(next) => setColor(next ?? "")} disabled={detailsLocked} />
        </label>
        <label className={styles.field}>
          <span>Material <small>(optional)</small></span>
          <MaterialSelect className={styles.select} value={material || null} onChange={(next) => setMaterial(next ?? "")} disabled={detailsLocked} />
        </label>
        <label className={styles.field}>
          <span>Season <small>(optional)</small></span>
          <MorphSelect
            className={styles.select}
            value={season}
            options={[{ value: "", label: "—" }, ...GARMENT_SEASONS.map((value) => ({ value, label: SEASON_LABELS[value] }))]}
            onChange={setSeason}
            disabled={detailsLocked}
          />
        </label>
        <label className={styles.field}>
          <span>Style <small>(optional · one, or your own)</small></span>
          <StyleSelect className={styles.select} value={pickedStyle} onChange={setPickedStyle} disabled={detailsLocked} />
        </label>
      </div>

      {/* The two optional extras together, under the details. */}
      <div className={styles.extras}>
        {sizeKind ? (
          <SizesFields kind={sizeKind} shirt={category === "tops"} cut={drawingCutOf(subcategory)} values={sizes} onChange={setSizes} disabled={detailsLocked} />
        ) : null}
        {/* Closed by default: most pieces need no note. */}
        <details className={styles.shapeNote}>
          <summary><span>Add a shape note</span> <small>for asymmetric or unusual cuts</small></summary>
          <label className={styles.field}>
            <span>Shape note <small>Optional. Tells the AI what to keep when it redraws your photo.</small></span>
            <textarea
              value={shapeNote}
              onChange={(event) => setShapeNote(event.target.value)}
              maxLength={SHAPE_NOTE_MAX_LENGTH}
              rows={3}
              disabled={busy}
              placeholder="e.g. Asymmetric coat: a long panel of the same fabric hangs below one side of the hem to the knee."
            />
          </label>
        </details>
      </div>

      <div className={styles.actions}>
        <button className={styles.submit} type="submit" disabled={busy}>
          {busy ? "Adding…" : garmentId ? "Retry upload" : "Add to wardrobe"}
        </button>
        <Link className={styles.cancel} href="/closet">Cancel</Link>
      </div>
      {busy ? <ProgressMeter value={percent} detail={status || "Starting"} /> : null}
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
  const { required, optional } = SIZES_OF[kind];
  // The size being typed or pointed at, drawn dark on the diagram.
  const [active, setActive] = useState<MeasurementKey | null>(null);
  const [hovered, setHovered] = useState<MeasurementKey | null>(null);
  const idBase = useId();
  const fieldId = (key: MeasurementKey) => `${idBase}-size-${key}`;
  const field = (key: MeasurementKey) => (
    <label key={key} className={styles.field} onPointerEnter={() => setHovered(key)} onPointerLeave={() => setHovered(null)}>
      <span>
        {MEASUREMENT_FIELDS[key].label}
        <SizeTip label={MEASUREMENT_FIELDS[key].label}>{MEASUREMENT_FIELDS[key].description}</SizeTip>
      </span>
      <input
        type="text"
        inputMode="decimal"
        value={values[key] ?? ""}
        onChange={(event) => onChange({ ...values, [key]: event.target.value })}
        onFocus={() => setActive(key)}
        onBlur={() => setActive((current) => (current === key ? null : current))}
        id={fieldId(key)}
        aria-label={`${MEASUREMENT_FIELDS[key].label} in cm`}
        placeholder="cm"
        disabled={disabled}
        autoComplete="off"
      />
    </label>
  );
  return (
    <details className={`${styles.shapeNote} ${styles.sizes}`}>
      <summary><span>Add sizes</span> <small>flat measurements in cm, for a true-to-size try-on</small></summary>
      <div className={styles.sizesWithDiagram}>
        <MeasureDiagram kind={kind} shirt={shirt} cut={cut} active={active ?? hovered} values={values} fieldId={fieldId} />
        <div className={styles.fields}>
          {[...required, ...optional].map(field)}
        </div>
      </div>
      {kind === "trousers" || kind === "shorts" ? <p className={styles.sizesNote}>Total length, or rise + inseam.</p> : null}
    </details>
  );
}
