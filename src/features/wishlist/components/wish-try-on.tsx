"use client";

import { useEffect, useRef, useState } from "react";
import { CloseIcon } from "@/components/icons/action-icons";
import { GarmentImage } from "@/features/garments/components/garment-image";
import type { GarmentCategory } from "@/features/garments/types";
import type { BodySpec } from "@/features/try-on/body/body-model";
import { TryOnView } from "@/features/try-on/components/try-on-view";
import { GARMENT_CATEGORIES } from "@/features/garments/constants";
import type { Wish } from "@/features/wishlist/repositories/postgres-wish-repository";
import styles from "@/features/wishlist/components/wishlist.module.css";

export interface WishPairPiece {
  readonly id: string;
  readonly name: string;
  readonly category: GarmentCategory;
  readonly imageUrl: string;
}

// Every kind of piece can be worn (try-on-plan's order, kept out of the browser: it brings sharp).
const WEARABLE: ReadonlySet<GarmentCategory> = new Set(GARMENT_CATEGORIES);

// With the wish, the look holds at most this many of the member's own pieces (the try-on takes 8).
const MAX_PAIRED = 4;

export const canTryOnWish = (wish: Pick<Wish, "imageUrl" | "category">) =>
  Boolean(wish.imageUrl && wish.category && WEARABLE.has(wish.category));

// "Does it go with my wardrobe?" (owner, 2026-11-23): the wish worn on the member's model, alone or
// with pieces they own. Choosing pieces only looks for a kept picture; a new one is made, and paid
// for in points like any try-on, when the member presses the button.
export function WishTryOn({ wish, pieces, body, onClose }: {
  readonly wish: Wish;
  readonly pieces: readonly WishPairPiece[];
  readonly body: BodySpec | null;
  readonly onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [paired, setPaired] = useState<readonly string[]>([]);
  // A piece of the wish's own kind would be worn in its place, so those are left out.
  const choices = pieces.filter((piece) => WEARABLE.has(piece.category) && piece.category !== wish.category);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  function toggle(id: string) {
    setPaired((current) => (current.includes(id)
      ? current.filter((entry) => entry !== id)
      : current.length >= MAX_PAIRED ? current : [...current, id]));
  }

  const ids = [wish.id, ...paired];

  return (
    <dialog ref={dialog} className={styles.tryDialog} aria-label={`Try on ${wish.name}`} onClose={onClose}
      onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }}>
      <div className={styles.tryBody}>
        <div className={styles.tryStage}>
          <TryOnView key={ids.join(",")} garmentIds={ids} onRequest body={body} />
        </div>
        <div className={styles.trySide}>
          <div className={styles.tryHead}>
            <div>
              <p className={styles.tryLabel}>Try before you buy</p>
              <h2>{wish.name}</h2>
            </div>
            <button type="button" className={styles.wishClose} aria-label="Close" title="Close" onClick={() => dialog.current?.close()}>
              <CloseIcon />
            </button>
          </div>
          <p className={styles.tryHint}>
            {choices.length
              ? `Wear it with up to ${MAX_PAIRED} pieces you own, or on its own. Nothing is made until you press the button.`
              : "Add pieces with photos to your closet to wear it with them."}
          </p>
          {choices.length ? (
            <ul className={styles.tryPieces}>
              {choices.map((piece) => {
                const on = paired.includes(piece.id);
                return (
                  <li key={piece.id}>
                    <button type="button" className={styles.tryPiece} aria-pressed={on} onClick={() => toggle(piece.id)}
                      disabled={!on && paired.length >= MAX_PAIRED} title={piece.name}>
                      <span className={styles.tryThumb}><GarmentImage src={piece.imageUrl} alt="" fill sizes="56px" /></span>
                      <span className={styles.tryName}>{piece.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
