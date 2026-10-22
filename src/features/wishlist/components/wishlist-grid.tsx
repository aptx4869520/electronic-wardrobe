"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { HeartIcon } from "@/components/icons/action-icons";
import { GarmentImage } from "@/features/garments/components/garment-image";
import { setPieceSaved } from "@/features/wishlist/actions/wishlist";
import type { WishlistPiece } from "@/features/wishlist/server/wishlist";
import styles from "@/features/wishlist/components/wishlist.module.css";

// Closet → Wishlist (ADR 0045): friends' pieces the member saved. A piece opens in its owner's
// closet; the heart takes it off the list.
export function WishlistGrid({ pieces }: { readonly pieces: readonly WishlistPiece[] }) {
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [message, setMessage] = useState("");
  const [, startTransition] = useTransition();
  const shown = pieces.filter((piece) => !removed.has(piece.id));

  function unsave(piece: WishlistPiece) {
    setRemoved((current) => new Set(current).add(piece.id));
    setMessage("");
    startTransition(async () => {
      const result = await setPieceSaved({ garmentId: piece.id, saved: false });
      if (result.ok) return;
      setRemoved((current) => {
        const next = new Set(current);
        next.delete(piece.id);
        return next;
      });
      setMessage(result.message);
    });
  }

  if (shown.length === 0) {
    return (
      <div className={styles.empty}>
        <p className={styles.eyebrow}>Wishlist</p>
        <h1>Nothing saved yet.</h1>
        <p>Open a friend&rsquo;s closet and press Save on a piece you like. It will wait for you here.</p>
        <Link href="/friends">Go to friends</Link>
      </div>
    );
  }

  return (
    <>
      <ul className={styles.grid}>
        {shown.map((piece) => (
          <li key={piece.id} className={styles.card}>
            <Link href={`/piece/${encodeURIComponent(piece.id)}`} className={styles.cardLink}>
              <span className={styles.media}>
                <GarmentImage src={piece.imageUrl} alt={`${piece.color ?? ""} ${piece.name}`.trim()} fill sizes="(max-width: 700px) 46vw, 22vw" />
              </span>
              <span className={styles.name}>{piece.name}</span>
              <span className={styles.owner}>from {piece.ownerName}</span>
            </Link>
            <button
              type="button"
              className={styles.unsave}
              onClick={() => unsave(piece)}
              aria-label={`Remove ${piece.name} from your Wishlist`}
              title="Remove from your Wishlist"
            >
              <HeartIcon filled />
            </button>
          </li>
        ))}
      </ul>
      {message ? <p className={styles.message} role="alert">{message}</p> : null}
    </>
  );
}
