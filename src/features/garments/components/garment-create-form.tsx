"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createGarment, prepareGarmentPhotoProcessing } from "@/features/garments/actions/garment-actions";
import { GARMENT_CATEGORIES, GARMENT_SEASONS } from "@/features/garments/constants";
import { GARMENT_FILTER_LABELS } from "@/features/garments/filter";
import type { GarmentCategory } from "@/features/garments/types";
import { uploadGarmentPhoto, type UploadStage } from "@/features/media/client/upload-garment-photo";
import styles from "@/features/garments/components/garment-create-form.module.css";

type Role = "front" | "back";

interface ChosenPhoto {
  readonly file: File;
  // Local object URL for the preview; revoked when replaced or when the form unmounts.
  readonly previewUrl: string;
}

const STAGE_LABELS: Record<UploadStage, string> = {
  preparing: "Preparing",
  uploading: "Uploading",
  processing: "Removing background",
};

const SEASON_LABELS: Record<(typeof GARMENT_SEASONS)[number], string> = {
  spring: "Spring",
  summer: "Summer",
  autumn: "Autumn",
  winter: "Winter",
  "all-season": "All seasons",
};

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

export function GarmentCreateForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<GarmentCategory | "">("");
  const [brand, setBrand] = useState("");
  const [color, setColor] = useState("");
  const [season, setSeason] = useState("");
  const [photos, setPhotos] = useState<Record<Role, ChosenPhoto | null>>({ front: null, back: null });
  const photosRef = useRef(photos);
  // Kept after a partial failure so a retry uploads only what is missing.
  const [garmentId, setGarmentId] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<Record<Role, boolean>>({ front: false, back: false });
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
  }

  function reset() {
    for (const photo of Object.values(photos)) if (photo) URL.revokeObjectURL(photo.previewUrl);
    setPhotos({ front: null, back: null });
    setName("");
    setCategory("");
    setBrand("");
    setColor("");
    setSeason("");
    setGarmentId(null);
    setUploaded({ front: false, back: false });
    setStatus("");
    setError("");
    setBusy(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!photos.front && !uploaded.front) {
      setError("Add a front photo.");
      return;
    }
    setBusy(true);
    setError("");

    try {
      let id = garmentId;
      if (!id) {
        setStatus("Saving details");
        const created = await createGarment({ name, category, brand, color, season });
        if (!created.ok) throw new Error(created.message);
        id = created.garmentId;
        setGarmentId(id);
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
        await uploadGarmentPhoto(garment, role, file, (stage) => {
          stages[role] = STAGE_LABELS[stage];
          showStages();
        });
        stages[role] = "Done";
        showStages();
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
          Take one photo of the front and, if you like, one of the back. The background is removed
          automatically so the piece can stand in your closet and turn around in 3D.
        </p>
      </header>

      <section className={styles.guide} aria-labelledby="photo-guide-title">
        <h2 id="photo-guide-title">How to photograph a piece</h2>
        <ul>
          <li>
            <strong>Lay it flat if you can.</strong> A bed, table, or clean floor gives the cleanest
            result. Hanging it on a wall also works: hangers, clips, and hooks are removed
            automatically, but a clip that covers the fabric can leave a small gap.
          </li>
          <li><strong>Keep the whole piece in the frame.</strong> Nothing cut off at the edges, no close-ups.</li>
          <li>
            <strong>Use a plain background that contrasts with it.</strong> Dark clothes on a light
            surface, light clothes on a dark one. Avoid patterned bedding or busy walls.
          </li>
          <li><strong>Shoot straight on in soft daylight.</strong> Avoid flash and strong shadows.</li>
          <li><strong>One piece per photo.</strong> For the back, turn the same piece over and shoot again from the same spot.</li>
          <li>Without a back photo, the 3D view shows the front on both sides.</li>
        </ul>
      </section>

      <div className={styles.photos}>
        <PhotoField
          role="front"
          label="Front photo"
          required={!uploaded.front}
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

      <div className={styles.fields}>
        <label className={styles.field}>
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
        <label className={styles.field}>
          <span>Category</span>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value as GarmentCategory)}
            required
            disabled={detailsLocked}
          >
            <option value="" disabled>Choose</option>
            {GARMENT_CATEGORIES.map((value) => (
              <option key={value} value={value}>{GARMENT_FILTER_LABELS[value]}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span>Brand <small>(optional)</small></span>
          <input value={brand} onChange={(event) => setBrand(event.target.value)} maxLength={120} disabled={detailsLocked} />
        </label>
        <label className={styles.field}>
          <span>Colour <small>(optional)</small></span>
          <input value={color} onChange={(event) => setColor(event.target.value)} maxLength={120} disabled={detailsLocked} />
        </label>
        <label className={styles.field}>
          <span>Season <small>(optional)</small></span>
          <select value={season} onChange={(event) => setSeason(event.target.value)} disabled={detailsLocked}>
            <option value="">—</option>
            {GARMENT_SEASONS.map((value) => (
              <option key={value} value={value}>{SEASON_LABELS[value]}</option>
            ))}
          </select>
        </label>
      </div>

      <div className={styles.actions}>
        <button className={styles.submit} type="submit" disabled={busy}>
          {busy ? "Adding…" : garmentId ? "Retry upload" : "Add to wardrobe"}
        </button>
        <Link className={styles.cancel} href="/closet">Cancel</Link>
      </div>
      <p className={styles.status} role="status" aria-live="polite">{status}</p>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
    </form>
  );
}
