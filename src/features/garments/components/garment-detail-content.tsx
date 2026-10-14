import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { GARMENT_FILTER_LABELS } from "@/features/garments/filter";
import { garmentBackImageUrl } from "@/features/garments/garment-images";
import { GarmentTurntableLoader } from "@/features/presentation-3d/components/garment-turntable-loader";
import type { Garment } from "@/features/garments/types";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/garments/components/closet.module.css";

interface GarmentDetailContentProps {
  readonly garment: Garment;
  readonly reducedMotion: boolean;
}

interface GarmentImage {
  readonly label: string;
  readonly src: string;
}

function getGarmentImages(garment: Garment): readonly GarmentImage[] {
  const backImage = garmentBackImageUrl(garment);

  return [
    { label: "Front", src: garment.imageUrl },
    { label: "Back", src: backImage },
  ];
}

export function GarmentDetailContent({ garment, reducedMotion }: GarmentDetailContentProps) {
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [show3d, setShow3d] = useState(false);
  const images = getGarmentImages(garment);
  const activeImage = images[activeImageIndex] ?? images[0];
  const frontImage = (
    <Image
      src={images[0].src}
      alt={`${garment.name} — ${images[0].label}`}
      fill
      sizes="(max-width: 800px) 82vw, 54vw"
    />
  );
  const detailRows = [
    ["Name", garment.name],
    ["Category", GARMENT_FILTER_LABELS[garment.category]],
    ["Brand", garment.brand ?? "Not recorded"],
    ["Color", garment.color ?? "Not recorded"],
    ["Season", garment.season ?? "Not recorded"],
    ["Material", garment.material ?? "Not recorded"],
    ["Notes", garment.notes ?? "No notes yet"],
  ] as const;

  return (
    <>
      <div className={styles.detailStage}>
        <div className={styles.detailVisualColumn}>
          <motion.div
            className={styles.detailHeroAsset}
            layoutId={`garment-asset-${garment.id}`}
            transition={reducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 190, damping: 26, mass: 0.9 }}
          >
            <AnimatePresence initial={false} mode="wait">
              <motion.div
                className={styles.detailImage}
                key={show3d ? "3d" : activeImage.src}
                initial={reducedMotion ? false : { opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.015 }}
                transition={{ duration: reducedMotion ? 0 : 0.24, ease: MOTION.easing.enter }}
              >
                {show3d ? (
                  <GarmentTurntableLoader
                    frontSrc={images[0].src}
                    backSrc={images[1]?.src ?? images[0].src}
                    label={garment.name}
                    reducedMotion={reducedMotion}
                    fallback={frontImage}
                  />
                ) : (
                  <Image
                    src={activeImage.src}
                    alt={`${garment.name} — ${activeImage.label}`}
                    fill
                    priority
                    sizes="(max-width: 800px) 82vw, 54vw"
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </motion.div>

          <motion.div
            className={styles.detailThumbnails}
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: reducedMotion ? 0 : 0.34, delay: reducedMotion ? 0 : 0.2 }}
            role="group"
            aria-label="Garment images"
          >
            {images.map((image, index) => (
              <button
                type="button"
                className={styles.detailThumbnail}
                data-active={!show3d && index === activeImageIndex}
                aria-label={`Show ${image.label.toLowerCase()} image`}
                aria-pressed={!show3d && index === activeImageIndex}
                onClick={() => {
                  setShow3d(false);
                  setActiveImageIndex(index);
                }}
                key={image.src}
              >
                <Image src={image.src} alt="" fill sizes="72px" />
              </button>
            ))}
            <button
              type="button"
              className={`${styles.detailThumbnail} ${styles.detailThumbnail3d}`}
              data-active={show3d}
              aria-label="Show 3D view"
              aria-pressed={show3d}
              onClick={() => setShow3d(true)}
            >
              3D
            </button>
          </motion.div>
        </div>
      </div>

      <motion.aside
        className={styles.detailPanel}
        initial={reducedMotion ? false : { x: "104%" }}
        animate={{ x: 0 }}
        exit={reducedMotion ? { opacity: 0 } : { x: "104%" }}
        transition={{ duration: reducedMotion ? 0 : 0.48, delay: reducedMotion ? 0 : 0.08, ease: MOTION.easing.enter }}
      >
        <div className={styles.detailPanelHeader}>
          <div>
            <p>Personal record</p>
            <h2 id="garment-detail-title">{garment.name}</h2>
          </div>
        </div>

        <dl className={styles.detailFields}>
          {detailRows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>

        <p className={styles.detailPanelNote}>
          Editing, adding images, and deleting will be enabled with the signed-in wardrobe.
        </p>
      </motion.aside>
    </>
  );
}
