import { motion } from "motion/react";
import { GarmentImage } from "@/features/garments/components/garment-image";
import { sizeLabel, subcategoryLabel } from "@/features/garments/constants";
import { usePrice } from "@/features/preferences/components/price-format";
import { GARMENT_FILTER_LABELS } from "@/features/garments/filter";
import type { Garment } from "@/features/garments/types";
import { garmentHasPhoto } from "@/features/wardrobe/member-wardrobe";
import styles from "@/features/garments/components/closet.module.css";

interface GarmentListViewProps {
  readonly garments: readonly Garment[];
  readonly onOpen: (garment: Garment, trigger: HTMLButtonElement) => void;
}

// The closet as a written list (ADR 0099): every piece, with or without a photo, one row each. Views
// follow the data, not payment: Grid and Cloud show the pieces with a photo, this shows them all.
export function GarmentListView({ garments, onOpen }: GarmentListViewProps) {
  const formatPrice = usePrice();
  return (
    <motion.div
      className={styles.listView}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      transition={{ duration: 0.22 }}
    >
      <ul className={styles.list} role="list">
        {garments.map((garment) => {
          const kind = garment.subcategory ? subcategoryLabel(garment.category, garment.subcategory) : GARMENT_FILTER_LABELS[garment.category];
          const details = [kind, garment.color, garment.size ? sizeLabel(garment.size) : null].filter(Boolean).join(" · ");
          const photo = garmentHasPhoto(garment);
          return (
            <li key={garment.id}>
              <button type="button" className={styles.listRow} onClick={(event) => onOpen(garment, event.currentTarget)} aria-label={`Open ${garment.name}`}>
                <span className={styles.listThumb} data-empty={!photo || undefined}>
                  {photo ? <GarmentImage src={garment.imageUrl} alt="" fill sizes="48px" /> : <span aria-hidden="true">{garment.name.slice(0, 1).toUpperCase()}</span>}
                </span>
                <span className={styles.listMain}>
                  <span className={styles.listName}>{garment.name}</span>
                  <span className={styles.listDetails}>{[garment.brand, details].filter(Boolean).join(" · ")}</span>
                </span>
                <span className={styles.listSide}>
                  {photo ? null : <span className={styles.listTag}>No photo</span>}
                  {garment.isSample ? <span className={styles.listTag}>Sample</span> : null}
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
