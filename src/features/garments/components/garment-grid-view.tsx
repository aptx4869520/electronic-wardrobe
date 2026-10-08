import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import type { Garment } from "@/features/garments/types";
import { GARMENT_FILTER_LABELS } from "@/features/garments/filter";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/garments/components/closet.module.css";

interface GarmentGridViewProps {
  readonly garments: readonly Garment[];
  readonly archive: readonly Garment[];
  readonly reducedMotion: boolean;
}

function formatIndex(index: number) {
  return String(index + 1).padStart(2, "0");
}

export function GarmentGridView({ garments, archive, reducedMotion }: GarmentGridViewProps) {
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
                <article>
                  <div className={styles.media}>
                    <motion.div
                      className={styles.garmentAsset}
                      layoutId={`garment-asset-${garment.id}`}
                      transition={transition}
                    >
                      <Image
                        src={garment.imageUrl}
                        alt={`${garment.color ?? ""} ${garment.name}`.trim()}
                        fill
                        priority={archiveIndex < 4}
                        sizes="(max-width: 700px) 70vw, (max-width: 1100px) 38vw, 27vw"
                      />
                    </motion.div>
                  </div>
                  <div className={styles.cardPrimary}>
                    <h3><span>{formatIndex(archiveIndex)}</span>{garment.name}</h3>
                    <p>{GARMENT_FILTER_LABELS[garment.category]}</p>
                  </div>
                  <p className={styles.cardSecondary}>
                    {garment.brand ?? "Independent"} / {garment.material ?? "Material unrecorded"}
                  </p>
                </article>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </motion.ul>
    </motion.div>
  );
}
