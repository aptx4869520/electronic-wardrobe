"use client";

/* eslint-disable @next/next/no-img-element -- signed storage addresses and placeholders, sized by CSS */
import { useState } from "react";
import { ArchiveDialog } from "@/features/garments/components/archive-dialog";
import type { Garment } from "@/features/garments/types";
import { usePrice } from "@/features/preferences/components/price-format";
import { formatDay } from "@/components/date-picker/date-picker";
import { useLocale, useMessages } from "@/i18n/client";
import styles from "@/features/garments/components/archive.module.css";

// Closet → Archive (owner chose sample A, 2026-11-26): the archived pieces as grey cards, a stamp for
// what happened to each, and the day and price below. Pressing one edits it or moves it back.
export function ArchiveGrid({ pieces }: { readonly pieces: readonly Garment[] }) {
  const t = useMessages().closet.archive;
  const locale = useLocale();
  const price = usePrice();
  const [open, setOpen] = useState<Garment | null>(null);

  if (pieces.length === 0) return <p className={styles.empty}>{t.empty}</p>;
  return (
    <>
      <ul className={styles.grid}>
        {pieces.map((piece) => {
          const archive = piece.archive;
          if (!archive) return null;
          const sold = archive.reason === "sold";
          return (
            <li key={piece.id}>
              <button type="button" className={styles.card} onClick={() => setOpen(piece)} aria-label={`${piece.name}, ${t.stamps[archive.reason]}`}>
                <span className={styles.stamp} data-reason={archive.reason}>{t.stamps[archive.reason]}</span>
                <img src={piece.imageUrl} alt="" className={styles.picture} />
                <span className={styles.name}>{piece.name}</span>
                <span className={styles.meta}>
                  {formatDay(archive.on, locale)}
                  {sold ? ` · ${archive.soldPrice != null ? t.soldFor(price(archive.soldPrice)) : t.noPrice}` : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {open ? <ArchiveDialog key={open.id} garment={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
