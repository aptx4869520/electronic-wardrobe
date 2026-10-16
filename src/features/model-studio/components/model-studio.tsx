"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { GarmentImage } from "@/features/garments/components/garment-image";
import {
  decodeLook,
  decodeSizes,
  DEFAULT_LOOK,
  encodeLook,
  encodeSizes,
  lookGarments,
  MODEL_GARMENTS,
  MODEL_SLOTS,
  setSize,
  SIZE_RANGE,
  toggleGarment,
  tryOnImageUrl,
  type ModelGarment,
  type ModelLook,
  type ModelSizes,
} from "@/features/model-studio/model-garments";
import styles from "@/features/model-studio/components/model-studio.module.css";

// Three.js loads only on this page, never with the rest of the site.
const ModelStage = dynamic(() => import("@/features/model-studio/components/model-stage"), { ssr: false });

// The try-on picture is the default view: it shows the look worn, which 3D cannot yet do.
type StudioView = "photo" | "3d";
const VIEWS: readonly { readonly view: StudioView; readonly label: string }[] = [
  { view: "photo", label: "On a model" },
  { view: "3d", label: "360°" },
];

const SEASON_LABELS: Record<string, string> = {
  spring: "Spring",
  summer: "Summer",
  autumn: "Autumn",
  winter: "Winter",
  "all-season": "All seasons",
};

export function ModelStudio() {
  const params = useSearchParams();
  const [look, setLook] = useState<ModelLook>(() =>
    params.has("look") ? decodeLook(params.get("look")) : DEFAULT_LOOK);
  const [sizes, setSizes] = useState<ModelSizes>(() => decodeSizes(params.get("size")));
  const [focusId, setFocusId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [interacted, setInteracted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [flips, setFlips] = useState(0);
  const [view, setView] = useState<StudioView>(() => (params.get("view") === "3d" ? "3d" : "photo"));

  // Keep the look and any resized pieces in the address bar so they can be shared.
  useEffect(() => {
    const query = new URLSearchParams({ look: encodeLook(look) });
    const size = encodeSizes(sizes, look);
    if (size) query.set("size", size);
    if (view === "3d") query.set("view", "3d");
    window.history.replaceState(window.history.state, "", `/model?${query.toString()}`);
  }, [look, sizes, view]);

  const worn = useMemo(() => lookGarments(look), [look]);
  const focus: ModelGarment | undefined = worn.find((garment) => garment.id === focusId) ?? worn.at(-1);
  const onInteract = useCallback(() => setInteracted(true), []);

  function choose(garment: ModelGarment) {
    const next = toggleGarment(look, garment.id);
    setLook(next);
    setFocusId(next[garment.slot] === garment.id ? garment.id : null);
    setCopied(false);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={styles.studio}>
      <h1 className={styles.srOnly}>Model</h1>

      <aside className={styles.wardrobe} aria-label="Wardrobe">
        <p className={styles.eyebrow}>Wardrobe</p>
        {MODEL_SLOTS.map(({ slot, label }) => {
          const items = MODEL_GARMENTS.filter((garment) => garment.slot === slot);
          if (items.length === 0) return null;
          return (
            <section key={slot} className={styles.slot} aria-labelledby={`slot-${slot}`}>
              <h2 id={`slot-${slot}`}>{label}</h2>
              <ul>
                {items.map((garment) => {
                  const wearing = look[garment.slot] === garment.id;
                  const size = sizes[garment.id] ?? 100;
                  return (
                    <li key={garment.id}>
                      <button
                        type="button"
                        className={styles.item}
                        aria-pressed={wearing}
                        onClick={() => choose(garment)}
                      >
                        <span className={styles.thumb}>
                          <GarmentImage src={garment.imageUrl} alt="" fill sizes="56px" />
                        </span>
                        <span className={styles.itemName}>{garment.name}</span>
                      </button>
                      {wearing && view === "3d" && (
                        <label className={styles.size}>
                          <span>Size</span>
                          <input
                            type="range"
                            min={SIZE_RANGE.min}
                            max={SIZE_RANGE.max}
                            step={SIZE_RANGE.step}
                            value={size}
                            aria-label={`${garment.name} size`}
                            onChange={(event) => {
                              setSizes((current) => setSize(current, garment.id, Number(event.target.value)));
                              setFocusId(garment.id);
                              setCopied(false);
                            }}
                          />
                          <output>{size}%</output>
                        </label>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        <p className={styles.note}>
          {view === "photo"
            ? "Demo pieces dressed on a display mannequin with AI try-on (IDM-VTON, CC BY-NC-SA 4.0; outerwear with Nano Banana). Your own pieces come later."
            : "Demo pieces, turned into 3D from their photos with AI. Use Size to settle how layers sit; your own pieces come later."}
        </p>
      </aside>

      <section className={styles.stage} aria-label={view === "photo" ? "Look on a model" : "3D look"}>
        <div className={styles.viewToggle} role="group" aria-label="View">
          {VIEWS.map((option) => (
            <button
              key={option.view}
              type="button"
              aria-pressed={view === option.view}
              onClick={() => setView(option.view)}
            >
              {option.label}
            </button>
          ))}
        </div>

        {view === "photo" ? (
          <figure className={styles.photo}>
            <Image
              src={tryOnImageUrl(look)}
              alt={worn.length > 0 ? `A model wearing ${worn.map((garment) => garment.name).join(", ")}` : "The model"}
              width={768}
              height={1024}
              sizes="(max-width: 720px) 100vw, 50vw"
              // Served as published (about 30 KB each): the optimiser caches by URL and would keep
              // showing an old picture after the try-on set is regenerated under the same name.
              unoptimized
              priority
            />
            {(look.shoes || look.bag) && (
              <figcaption>Shoes and bags are shown in 360°; the try-on dresses clothing only.</figcaption>
            )}
          </figure>
        ) : (
          <>
            <ModelStage
              look={look}
              sizes={sizes}
              flips={flips}
              onLoadingChange={setLoading}
              onInteract={onInteract}
              fallback={<p className={styles.fallback}>3D is not available in this browser.</p>}
            />

            {worn.length === 0 && <p className={styles.empty}>Choose pieces from the wardrobe to build a look.</p>}

            <p className={styles.status} aria-live="polite">
              {loading ? "Loading pieces…" : interacted ? "" : "Drag to turn · Tap to see the back · Scroll or pinch to zoom"}
            </p>
          </>
        )}

        <div className={styles.caption}>
          {focus ? (
            <>
              <p className={styles.captionName}>{focus.name}</p>
              <p className={styles.captionMeta}>
                {[focus.brand, focus.season ? SEASON_LABELS[focus.season] ?? focus.season : null]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </>
          ) : null}
        </div>

        <div className={styles.actions}>
          {view === "3d" && (
            <button type="button" onClick={() => setFlips((count) => count + 1)} disabled={worn.length === 0}>
              {flips % 2 === 0 ? "Show back" : "Show front"}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setLook({});
              setSizes({});
              setFocusId(null);
            }}
            disabled={worn.length === 0}
          >
            Clear
          </button>
          <button type="button" className={styles.primary} onClick={copyLink} disabled={worn.length === 0}>
            {copied ? "Link copied" : "Copy look link"}
          </button>
        </div>
      </section>
    </div>
  );
}
