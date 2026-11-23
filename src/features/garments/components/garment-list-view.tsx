import { motion } from "motion/react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { listWornDays } from "@/features/calendar/actions/calendar";
import { localDay } from "@/features/calendar/calendar-day";
import { GarmentImage } from "@/features/garments/components/garment-image";
import { sizeLabel } from "@/features/garments/constants";
import { perWear, wearByPiece, type PieceWear, type WornDayLike } from "@/features/garments/piece-wear";
import { usePrice } from "@/features/preferences/components/price-format";
import type { Garment } from "@/features/garments/types";
import { garmentHasPhoto } from "@/features/wardrobe/member-wardrobe";
import { useLocale, useMessages } from "@/i18n/client";
import { shortDayFormat } from "@/i18n/messages";
import styles from "@/features/garments/components/closet.module.css";
import { garmentWords } from "@/features/garments/garment-words";

interface GarmentListViewProps {
  readonly garments: readonly Garment[];
  readonly onOpen: (garment: Garment, trigger: HTMLButtonElement) => void;
  // The member's own closet: how often each piece was worn, from their calendar (owner, 2026-11-23).
  readonly withWear?: boolean;
}

const noSubscribe = () => () => {};
const NO_WEAR: ReadonlyMap<string, PieceWear> = new Map();

// The closet as a written list (ADR 0099): every piece, with or without a photo, one row each. Views
// follow the data, not payment: Grid and Cloud show the pieces with a photo, this shows them all.
// The middle holds what helps most in choosing and keeping (owner, 2026-11-23): how often it was worn,
// when last, and what each wear cost.
export function GarmentListView({ garments, onOpen, withWear = false }: GarmentListViewProps) {
  const formatPrice = usePrice();
  const t = useMessages().list;
  const g = garmentWords(useMessages().garment);
  const dayFormat = shortDayFormat(useLocale());
  const shortDay = (value: string) => dayFormat.format(new Date(`${value}T00:00:00Z`));
  const [days, setDays] = useState<readonly WornDayLike[] | null>(null);
  const today = useSyncExternalStore(noSubscribe, () => localDay(), () => null);

  // The calendar is read only when the list is shown, so the other views do not wait for it.
  useEffect(() => {
    if (!withWear) return;
    let live = true;
    void listWornDays().then((found) => { if (live) setDays(found); });
    return () => { live = false; };
  }, [withWear]);

  const wear = useMemo(() => (days && today ? wearByPiece(days, today) : NO_WEAR), [days, today]);
  const ready = withWear && days !== null && today !== null;

  return (
    <motion.div
      className={styles.listView}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      transition={{ duration: 0.22 }}
    >
      <ul className={styles.list} role="list" data-wear={withWear || undefined}>
        {garments.map((garment) => {
          const kind = garment.subcategory ? g.kind(garment.category, garment.subcategory) : g.category(garment.category);
          const details = [kind, garment.color, garment.size ? sizeLabel(garment.size) : null].filter(Boolean).join(" · ");
          const photo = garmentHasPhoto(garment);
          const worn = wear.get(garment.id);
          const each = perWear(garment.purchasePrice, worn?.wears ?? 0);
          return (
            <li key={garment.id}>
              <button type="button" className={styles.listRow} onClick={(event) => onOpen(garment, event.currentTarget)} aria-label={t.open(garment.name)}>
                <span className={styles.listThumb} data-empty={!photo || undefined}>
                  {photo ? <GarmentImage src={garment.imageUrl} alt="" fill sizes="48px" /> : <span aria-hidden="true">{garment.name.slice(0, 1).toUpperCase()}</span>}
                </span>
                <span className={styles.listMain}>
                  <span className={styles.listName}>{garment.name}</span>
                  <span className={styles.listDetails}>{[garment.brand, details].filter(Boolean).join(" · ")}</span>
                </span>
                {withWear ? (
                  // Three small labelled figures (owner, 2026-11-23): times worn, last worn, cost per wear.
                  <span className={styles.listWear} aria-busy={!ready} data-never={ready && !worn ? true : undefined}>
                    <span className={styles.listStat}>
                      <span className={styles.listStatLabel}><WornIcon />{t.statWorn}</span>
                      <span className={styles.listStatValue}>{ready ? t.times(worn?.wears ?? 0) : "…"}</span>
                    </span>
                    <span className={styles.listStat}>
                      <span className={styles.listStatLabel}>{t.statLast}</span>
                      <span className={styles.listStatValue}>{ready ? (worn?.lastWorn ? shortDay(worn.lastWorn) : "—") : "…"}</span>
                    </span>
                    <span className={styles.listStat}>
                      <span className={styles.listStatLabel}>{t.statPerWear}</span>
                      <span className={styles.listStatValue}>{ready ? (each !== null ? formatPrice(each) : "—") : "…"}</span>
                    </span>
                  </span>
                ) : null}
                <span className={styles.listSide}>
                  {photo ? null : <span className={styles.listTag}>{t.noPhoto}</span>}
                  {garment.isSample ? <span className={styles.listTag}>{t.sample}</span> : null}
                  {garment.purchasePrice != null ? <span className={styles.listPrice}>{formatPrice(garment.purchasePrice)}</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </motion.div>
  );
}

// A small calendar tick: a day the piece was worn.
function WornIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2.5" y="3.5" width="11" height="10" rx="2" />
      <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3M6 10l1.5 1.5L10.5 8.5" />
    </svg>
  );
}
