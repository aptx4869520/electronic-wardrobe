"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { GarmentImage } from "@/features/garments/components/garment-image";
import {
  decodeLook,
  DEFAULT_LOOK,
  encodeLook,
  lookGarments,
  MODEL_GARMENTS,
  MODEL_SLOTS,
  toggleGarment,
  TRY_ON_SLOTS,
  tryOnImageUrl,
  type ModelGarment,
  type ModelLook,
} from "@/features/model-studio/model-garments";
import styles from "@/features/model-studio/components/model-studio.module.css";

const SEASON_LABELS: Record<string, string> = {
  spring: "Spring",
  summer: "Summer",
  autumn: "Autumn",
  winter: "Winter",
  "all-season": "All seasons",
};

// The Model page shows a look worn by the faceless mannequin (AI try-on, ADR 0022, 0024). It
// dresses clothing only, so shoes and bags are not offered here; the 360° view of the demo
// garments lives on Compose.
const TRY_ON_SLOT_SET: ReadonlySet<string> = new Set(TRY_ON_SLOTS);

function clothingOnly(look: ModelLook): ModelLook {
  return Object.fromEntries(Object.entries(look).filter(([slot]) => TRY_ON_SLOT_SET.has(slot)));
}

export function ModelStudio() {
  const params = useSearchParams();
  const [look, setLook] = useState<ModelLook>(() =>
    clothingOnly(params.has("look") ? decodeLook(params.get("look")) : DEFAULT_LOOK));
  const [focusId, setFocusId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Keep the look in the address bar so it can be shared.
  useEffect(() => {
    const query = new URLSearchParams({ look: encodeLook(look) });
    window.history.replaceState(window.history.state, "", `/model?${query.toString()}`);
  }, [look]);

  const worn = useMemo(() => lookGarments(look), [look]);
  const focus: ModelGarment | undefined = worn.find((garment) => garment.id === focusId) ?? worn.at(-1);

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
        {MODEL_SLOTS.filter(({ slot }) => TRY_ON_SLOT_SET.has(slot)).map(({ slot, label }) => {
          const items = MODEL_GARMENTS.filter((garment) => garment.slot === slot);
          if (items.length === 0) return null;
          return (
            <section key={slot} className={styles.slot} aria-labelledby={`slot-${slot}`}>
              <h2 id={`slot-${slot}`}>{label}</h2>
              <ul>
                {items.map((garment) => (
                  <li key={garment.id}>
                    <button
                      type="button"
                      className={styles.item}
                      aria-pressed={look[garment.slot] === garment.id}
                      onClick={() => choose(garment)}
                    >
                      <span className={styles.thumb}>
                        <GarmentImage src={garment.imageUrl} alt="" fill sizes="56px" />
                      </span>
                      <span className={styles.itemName}>{garment.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <p className={styles.note}>
          Demo pieces dressed on a barefoot display mannequin with AI try-on (IDM-VTON, CC BY-NC-SA 4.0;
          dresses and outerwear with Nano Banana). Shoes, bags and the 360° view are on Compose.
        </p>
      </aside>

      <section className={styles.stage} aria-label="Look on a model">
        <figure className={styles.photo}>
          <Image
            src={tryOnImageUrl(look)}
            alt={worn.length > 0 ? `A mannequin wearing ${worn.map((garment) => garment.name).join(", ")}` : "The mannequin"}
            width={768}
            height={1024}
            sizes="(max-width: 720px) 100vw, 50vw"
            // Served as published (about 30 KB each): the optimiser caches by URL and would keep
            // showing an old picture after the try-on set is regenerated under the same name.
            unoptimized
            priority
          />
        </figure>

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
          <button
            type="button"
            onClick={() => {
              setLook({});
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
