import { GarmentImage } from "@/features/garments/components/garment-image";
import { AnimatePresence, motion } from "motion/react";
import type { Garment } from "@/features/garments/types";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/garments/components/closet.module.css";

interface GarmentGridViewProps {
  readonly garments: readonly Garment[];
  readonly archive: readonly Garment[];
  readonly reducedMotion: boolean;
  readonly onOpen: (garment: Garment, trigger: HTMLButtonElement) => void;
}

export function GarmentGridView({ garments, archive, reducedMotion, onOpen }: GarmentGridViewProps) {
  const transition = reducedMotion
    ? { duration: 0 }
    : { duration: 0.46, ease: MOTION.easing.enter };

  return (
    <motion.div
      className={styles.gridView}
      initial={reducedMotion ? false : { opacity: 0, scale: 0.992 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.992 }}
      transition={{ duration: reducedMotion ? 0 : 0.22 }}
    >
      <motion.ul className={styles.grid} layout={!reducedMotion} role="list">
        <AnimatePresence initial={false} mode="popLayout">
          {garments.map((garment) => {
            const archiveIndex = archive.findIndex((item) => item.id === garment.id);

            return (
              <motion.li
                className={styles.card}
                key={garment.id}
                layout={!reducedMotion}
                transition={transition}
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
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
                  </div>
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </motion.ul>
    </motion.div>
  );
}
