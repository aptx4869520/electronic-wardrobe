import { GarmentImage } from "@/features/garments/components/garment-image";
import { AnimatePresence, motion } from "motion/react";
import type { Garment } from "@/features/garments/types";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/garments/components/closet.module.css";

interface GarmentGridViewProps {
  readonly garments: readonly Garment[];
  readonly archive: readonly Garment[];
  readonly onOpen: (garment: Garment, trigger: HTMLButtonElement) => void;
  // A line under the pieces, such as how many are in the list without a photo.
  readonly footnote?: React.ReactNode;
}

export function GarmentGridView({ garments, archive, onOpen, footnote = null }: GarmentGridViewProps) {
  const transition = { duration: 0.46, ease: MOTION.easing.enter };

  return (
    <motion.div
      className={styles.gridView}
      initial={{ opacity: 0, scale: 0.992 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.992 }}
      transition={{ duration: 0.22 }}
    >
      <motion.ul className={styles.grid} layout role="list">
        <AnimatePresence initial={false} mode="popLayout">
          {garments.map((garment) => {
            const archiveIndex = archive.findIndex((item) => item.id === garment.id);

            return (
              <motion.li
                className={styles.card}
                key={garment.id}
                layout
                transition={transition}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
              >
                <button
                  className={styles.cardButton}
                  type="button"
                  onClick={(event) => onOpen(garment, event.currentTarget)}
                  aria-label={`Open ${garment.name}`}
                >
                  <div className={styles.media}>
                    <motion.div
                      className={styles.garmentAsset}
                      layoutId={`garment-asset-${garment.id}`}
                      transition={transition}
                    >
                      <GarmentImage
                        src={garment.imageUrl}
                        alt={`${garment.color ?? ""} ${garment.name}`.trim()}
                        fill
                        priority={archiveIndex < 4}
                        sizes="(max-width: 700px) 48vw, (max-width: 1100px) 31vw, 23vw"
                      />
                    </motion.div>
                    {garment.isSample ? <span className={styles.sampleBadge}>Sample</span> : null}
                  </div>
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </motion.ul>
      {footnote ? <p className={styles.gridFootnote}>{footnote}</p> : null}
    </motion.div>
  );
}
