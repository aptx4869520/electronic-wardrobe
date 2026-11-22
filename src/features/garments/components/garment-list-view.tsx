import { motion } from "motion/react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { listWornDays } from "@/features/calendar/actions/calendar";
import { localDay } from "@/features/calendar/calendar-day";
import { GarmentImage } from "@/features/garments/components/garment-image";
import { formatPrice, sizeLabel, subcategoryLabel } from "@/features/garments/constants";
import { GARMENT_FILTER_LABELS } from "@/features/garments/filter";
import { perWear, sortPieces, wearByPiece, type ListSort, type PieceWearRow, type WornDayLike } from "@/features/garments/list-columns";
import type { Garment } from "@/features/garments/types";
import { garmentHasPhoto } from "@/features/wardrobe/member-wardrobe";
import styles from "@/features/garments/components/closet.module.css";

interface GarmentListViewProps {
  readonly garments: readonly Garment[];
  readonly onOpen: (garment: Garment, trigger: HTMLButtonElement) => void;
  // The member's own closet: wear counts come from their calendar. Friends and visitors see none.
  readonly withWear?: boolean;
}

const SHORT_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });
const shortDay = (value: string) => SHORT_DAY.format(new Date(`${value}T00:00:00Z`));
const noop = () => () => {};
const NO_WEAR: ReadonlyMap<string, PieceWearRow> = new Map();

const COLUMNS: readonly { readonly sort: ListSort; readonly label: string; readonly wear?: boolean; readonly numeric?: boolean }[] = [
  { sort: "name", label: "Piece" },
  { sort: "category", label: "Kind" },
  { sort: "wears", label: "Worn", wear: true, numeric: true },
  { sort: "perWear", label: "Per wear", wear: true, numeric: true },
  { sort: "lastWorn", label: "Last worn", wear: true },
  { sort: "price", label: "Price", numeric: true },
];

// The closet as a written list (ADR 0099): every piece, with or without a photo, one row each, as a
// table to scan and sort on a wide screen and a plain list on a phone. Views follow the data, not
// payment: Grid and Cloud show the pieces with a photo, this shows them all.
export function GarmentListView({ garments, onOpen, withWear = false }: GarmentListViewProps) {
  const [days, setDays] = useState<readonly WornDayLike[] | null>(null);
  const [sort, setSort] = useState<{ by: ListSort; descending: boolean } | null>(null);
  const today = useSyncExternalStore(noop, () => localDay(), () => null);

  // The calendar is read only when the list is shown, so the other views do not wait for it.
  useEffect(() => {
    if (!withWear) return;
    let live = true;
    void listWornDays().then((found) => { if (live) setDays(found); });
    return () => { live = false; };
  }, [withWear]);

  const wear = useMemo(() => (days && today ? wearByPiece(days, today) : NO_WEAR), [days, today]);
  const rows = useMemo(() => (sort ? sortPieces(garments, wear, sort.by, sort.descending) : garments), [garments, wear, sort]);
  const columns = COLUMNS.filter((column) => withWear || !column.wear);
  const ready = days !== null && today !== null;

  function sortBy(by: ListSort) {
    // Counts, prices and days start high (most worn, dearest, latest); words start at A.
    const firstDescending = by === "wears" || by === "perWear" || by === "price" || by === "lastWorn";
    setSort((current) => (current?.by === by ? { by, descending: !current.descending } : { by, descending: firstDescending }));
  }

  return (
    <motion.div
      className={styles.listView}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      transition={{ duration: 0.22 }}
    >
      <div className={styles.list} data-wear={withWear || undefined} role="table" aria-label="Your pieces">
        <div className={`${styles.listRow} ${styles.listHead}`} role="row">
          {columns.map((column) => {
            const active = sort?.by === column.sort;
            return (
              <span key={column.sort} role="columnheader" className={styles.listCell} data-col={column.sort} data-numeric={column.numeric || undefined}
                aria-sort={active ? (sort.descending ? "descending" : "ascending") : "none"}>
                <button type="button" className={styles.listSort} onClick={() => sortBy(column.sort)} data-active={active || undefined}>
                  {column.label}
                  <span aria-hidden="true" className={styles.listSortMark}>{active ? (sort.descending ? "↓" : "↑") : ""}</span>
                </button>
              </span>
            );
          })}
        </div>
        {rows.map((garment) => {
          const kind = garment.subcategory ? subcategoryLabel(garment.category, garment.subcategory) : GARMENT_FILTER_LABELS[garment.category];
          const look = [garment.color, garment.size ? sizeLabel(garment.size) : null].filter(Boolean).join(" · ");
          const photo = garmentHasPhoto(garment);
          const worn = wear.get(garment.id);
          const each = perWear(garment.purchasePrice, worn?.wears ?? 0);
          return (
            <button key={garment.id} type="button" role="row" className={styles.listRow} onClick={(event) => onOpen(garment, event.currentTarget)} aria-label={`Open ${garment.name}`}>
              <span role="cell" className={`${styles.listCell} ${styles.listPiece}`} data-col="name">
                <span className={styles.listThumb} data-empty={!photo || undefined}>
                  {photo ? <GarmentImage src={garment.imageUrl} alt="" fill sizes="48px" /> : <span aria-hidden="true">{garment.name.slice(0, 1).toUpperCase()}</span>}
                </span>
                <span className={styles.listMain}>
                  <span className={styles.listName}>
                    <span className={styles.listNameText}>{garment.name}</span>
                    {photo ? null : <span className={styles.listTag}>No photo</span>}
                    {garment.isSample ? <span className={styles.listTag}>Sample</span> : null}
                  </span>
                  <span className={styles.listDetails} data-wide>{garment.brand ?? ""}</span>
                  <span className={styles.listDetails} data-narrow>{[garment.brand, kind, look].filter(Boolean).join(" · ")}</span>
                </span>
              </span>
              <span role="cell" className={styles.listCell} data-col="category">
                <span className={styles.listKind}>{kind}</span>
                {look ? <span className={styles.listColor}>{look}</span> : null}
              </span>
              {withWear ? (
                <>
                  <span role="cell" className={styles.listCell} data-col="wears" data-numeric>{ready ? (worn?.wears ?? 0) : "…"}</span>
                  <span role="cell" className={styles.listCell} data-col="perWear" data-numeric>{ready ? (each != null ? formatPrice(each) : "—") : "…"}</span>
                  <span role="cell" className={styles.listCell} data-col="lastWorn">{ready ? (worn?.lastWorn ? shortDay(worn.lastWorn) : "Not yet") : "…"}</span>
                </>
              ) : null}
              <span role="cell" className={styles.listCell} data-col="price" data-numeric>
                {garment.purchasePrice != null ? formatPrice(garment.purchasePrice) : "—"}
              </span>
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}
