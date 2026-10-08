import Image from "next/image";
import { motion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type WheelEvent } from "react";
import type { Garment } from "@/features/garments/types";
import { GARMENT_FILTER_LABELS } from "@/features/garments/filter";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/garments/components/closet.module.css";

interface GarmentCircleViewProps {
  readonly garments: readonly Garment[];
  readonly archive: readonly Garment[];
  readonly selectedId?: string;
  readonly onSelect: (garmentId: string) => void;
  readonly reducedMotion: boolean;
}

interface StageSize {
  readonly width: number;
  readonly height: number;
}

function wrapIndex(index: number, length: number) {
  return ((index % length) + length) % length;
}

function circularOffset(index: number, activeIndex: number, length: number) {
  const raw = index - activeIndex;
  return ((raw + length / 2) % length + length) % length - length / 2;
}

export function GarmentCircleView({
  garments,
  archive,
  selectedId,
  onSelect,
  reducedMotion,
}: GarmentCircleViewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const lastWheelAt = useRef(0);
  const [stageSize, setStageSize] = useState<StageSize>({ width: 960, height: 720 });
  const activeIndex = Math.max(0, garments.findIndex((garment) => garment.id === selectedId));
  const activeGarment = garments[activeIndex];

  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;

    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setStageSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const step = useCallback((direction: number) => {
    if (!garments.length) return;
    const nextIndex = wrapIndex(activeIndex + direction, garments.length);
    onSelect(garments[nextIndex].id);
  }, [activeIndex, garments, onSelect]);

  function handleWheel(event: WheelEvent<HTMLDivElement>) {
    const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (Math.abs(delta) < 8) return;

    event.preventDefault();
    const now = performance.now();
    if (now - lastWheelAt.current < 220) return;
    lastWheelAt.current = now;
    step(delta > 0 ? 1 : -1);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (["ArrowRight", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      step(1);
    }
    if (["ArrowLeft", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      step(-1);
    }
    if (event.key === "Home" && garments[0]) {
      event.preventDefault();
      onSelect(garments[0].id);
    }
    if (event.key === "End" && garments.at(-1)) {
      event.preventDefault();
      onSelect(garments.at(-1)!.id);
    }
  }

  const radiusX = Math.max(92, Math.min(stageSize.width * 0.31, 430));
  const radiusY = Math.max(150, Math.min(stageSize.height * 0.32, 300));

  return (
    <motion.div
      className={styles.circleView}
      ref={stageRef}
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label="Circle garment view. Use arrow keys, mouse wheel, or drag to browse."
      onWheel={handleWheel}
      onKeyDown={handleKeyDown}
      initial={reducedMotion ? false : { opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
      transition={{ duration: reducedMotion ? 0 : 0.26, ease: MOTION.easing.enter }}
    >
      <motion.div
        className={styles.circleDragSurface}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.12}
        onDragEnd={(_, info) => {
          if (Math.abs(info.offset.x) < 36) return;
          step(info.offset.x < 0 ? 1 : -1);
        }}
        aria-hidden="true"
      />

      <ol className={styles.circleList} aria-label="Garments">
        {garments.map((garment, index) => {
          const offset = circularOffset(index, activeIndex, garments.length);
          const angle = offset * ((Math.PI * 2) / garments.length);
          const depth = (Math.cos(angle) + 1) / 2;
          const isActive = index === activeIndex;
          const archiveIndex = archive.findIndex((item) => item.id === garment.id);

          return (
            <motion.li
              className={styles.circleItem}
              data-active={isActive}
              aria-current={isActive ? "true" : undefined}
              key={garment.id}
              animate={{
                x: Math.cos(angle) * radiusX,
                y: Math.sin(angle) * radiusY,
                scale: isActive ? 1.08 : 0.58 + depth * 0.25,
                opacity: isActive ? 1 : 0.25 + depth * 0.62,
              }}
              transition={reducedMotion
                ? { duration: 0 }
                : { duration: 0.52, ease: MOTION.easing.enter }}
              style={{ zIndex: isActive ? 30 : 10 + Math.round(depth * 10) }}
            >
              <article>
                <div className={styles.circleMedia}>
                  <Image
                    src={garment.imageUrl}
                    alt=""
                    fill
                    sizes="(max-width: 700px) 34vw, 18vw"
                  />
                </div>
                <span className={styles.circleItemIndex}>{String(archiveIndex + 1).padStart(2, "0")}</span>
              </article>
            </motion.li>
          );
        })}
      </ol>

      {activeGarment ? (
        <div className={styles.circleInfo} aria-live="polite">
          <p>{GARMENT_FILTER_LABELS[activeGarment.category]}</p>
          <h2>{activeGarment.name}</h2>
          <span>{activeGarment.brand ?? "Independent"} / {activeGarment.material ?? "Unrecorded"}</span>
        </div>
      ) : null}

      <div className={styles.circleControls}>
        <button type="button" onClick={() => step(-1)} aria-label="Previous garment">←</button>
        <span>{String(activeIndex + 1).padStart(2, "0")} / {String(garments.length).padStart(2, "0")}</span>
        <button type="button" onClick={() => step(1)} aria-label="Next garment">→</button>
      </div>
    </motion.div>
  );
}
