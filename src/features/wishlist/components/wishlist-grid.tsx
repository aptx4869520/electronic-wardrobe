"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { HeartIcon } from "@/components/icons/action-icons";
import { GarmentImage } from "@/features/garments/components/garment-image";
import { setPieceSaved } from "@/features/wishlist/actions/wishlist";
import type { WishlistPiece } from "@/features/wishlist/server/wishlist";
import { useMessages } from "@/i18n/client";
import styles from "@/features/wishlist/components/wishlist.module.css";

// Closet → Wishlist (ADR 0045): friends' pieces the member saved. A piece opens in its owner's
// closet; the heart takes it off the list.
// `compact`: under the member's own wishes (ADR 0099), an empty list is one line instead of a page.
export function WishlistGrid({ pieces, compact = false }: { readonly pieces: readonly WishlistPiece[]; readonly compact?: boolean }) {
  const t = useMessages().closet.wishlist;
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [message, setMessage] = useState("");
  const [, startTransition] = useTransition();
  // Whose pieces to show (owner, 2026-10-24): with many saved, the list narrows to one friend.
  const [owner, setOwner] = useState<string | null>(null);
  const kept = pieces.filter((piece) => !removed.has(piece.id));
  const owners = [...new Map(kept.map((piece) => [piece.ownerId, piece.ownerName])).entries()].map(([id, name]) => ({
    id,
    name,
    count: kept.filter((piece) => piece.ownerId === id).length,
  }));
  const ownerShown = owner && owners.some((entry) => entry.id === owner) ? owner : null;
  const shown = ownerShown ? kept.filter((piece) => piece.ownerId === ownerShown) : kept;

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

  if (kept.length === 0 && compact) {
    return <p className={styles.emptyLine}>{t.emptyLineBefore}<Link href="/friends">{t.emptyLineLink}</Link>{t.emptyLineAfter}</p>;
  }
  if (kept.length === 0) {
    return (
      <div className={styles.empty}>
        <p className={styles.eyebrow}>{t.eyebrow}</p>
        <h1>{t.emptyTitle}</h1>
        <p>{t.emptyBody}</p>
        <Link href="/friends">{t.goToFriends}</Link>
      </div>
    );
  }

  return (
    <>
      {owners.length > 1 ? (
        <div className={styles.owners} role="group" aria-label={t.owners}>
          <button type="button" aria-pressed={!ownerShown} onClick={() => setOwner(null)}>
            {t.all} <span>{kept.length}</span>
          </button>
          {owners.map((entry) => (
            <button key={entry.id} type="button" aria-pressed={ownerShown === entry.id} onClick={() => setOwner(entry.id)}>
              {entry.name} <span>{entry.count}</span>
            </button>
          ))}
        </div>
      ) : null}
      <ul className={styles.grid}>
        {shown.map((piece) => (
          <li key={piece.id} className={styles.card}>
            <Link href={`/piece/${encodeURIComponent(piece.id)}`} className={styles.cardLink}>
              <span className={styles.media}>
                <GarmentImage src={piece.imageUrl} alt={`${piece.color ?? ""} ${piece.name}`.trim()} fill sizes="(max-width: 700px) 46vw, 22vw" />
              </span>
              <span className={styles.name}>{piece.name}</span>
              <span className={styles.owner}>{t.from(piece.ownerName)}</span>
            </Link>
            <button
              type="button"
              className={styles.unsave}
              onClick={() => unsave(piece)}
              aria-label={t.removeLabel(piece.name)}
              title={t.removeTitle}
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
