import Image from "next/image";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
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

interface CircleGarmentItemProps {
  readonly garment: Garment;
  readonly archiveIndex: number;
  readonly index: number;
  readonly length: number;
  readonly radiusX: number;
  readonly radiusY: number;
  readonly rotation: MotionValue<number>;
  readonly reducedMotion: boolean;
  readonly isActive: boolean;
}

function CircleGarmentItem({
  garment,
  archiveIndex,
  index,
  length,
  radiusX,
  radiusY,
  rotation,
  reducedMotion,
  isActive,
}: CircleGarmentItemProps) {
  const baseAngle = index * ((Math.PI * 2) / length);
  const x = useTransform(rotation, (value) => Math.cos(value + baseAngle) * radiusX);
  const y = useTransform(rotation, (value) => Math.sin(value + baseAngle) * radiusY);
  const depth = useTransform(rotation, (value) => (Math.cos(value + baseAngle) + 1) / 2);
  const scale = useTransform(depth, [0, 1], [0.66, 1]);
  const opacity = useTransform(depth, [0, 1], [0.38, 1]);

  return (
    <motion.li
      className={styles.circleItem}
      data-active={isActive}
      aria-current={isActive ? "true" : undefined}
      style={{ x, y, scale, opacity, zIndex: isActive ? 30 : 12 }}
    >
      <article>
        <motion.div
          className={`${styles.garmentAsset} ${styles.circleGarmentAsset}`}
          layoutId={`garment-asset-${garment.id}`}
          transition={reducedMotion
            ? { duration: 0 }
            : { duration: 0.52, ease: MOTION.easing.enter }}
        >
          <Image
            src={garment.imageUrl}
            alt=""
            fill
            priority={index < 4}
            sizes="(max-width: 700px) 36vw, 16vw"
          />
        </motion.div>
        <span className={styles.circleItemIndex}>{String(archiveIndex + 1).padStart(2, "0")}</span>
      </article>
    </motion.li>
  );
}

export function GarmentCircleView({
  garments,
  archive,
  selectedId,
  onSelect,
  reducedMotion,
}: GarmentCircleViewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const snapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [stageSize, setStageSize] = useState<StageSize>({ width: 960, height: 720 });
  const activeIndex = Math.max(0, garments.findIndex((garment) => garment.id === selectedId));
  const activeGarment = garments[activeIndex];
  const angleStep = (Math.PI * 2) / Math.max(garments.length, 1);
  const targetRotation = useMotionValue(-activeIndex * angleStep);
  const renderedRotation = useSpring(targetRotation, reducedMotion
    ? { stiffness: 1000, damping: 100, mass: 0.01 }
    : { stiffness: 52, damping: 17, mass: 1.08 });
  const garmentSetKey = garments.map((garment) => garment.id).join("|");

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

  useEffect(() => {
    targetRotation.set(-activeIndex * angleStep);
  // Rebase rotation only when filtering changes the available garment set.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [garmentSetKey]);

  useEffect(() => () => {
    if (snapTimer.current) clearTimeout(snapTimer.current);
  }, []);

  const updateSelection = useCallback((angle: number) => {
    if (!garments.length) return;
    const nextIndex = wrapIndex(Math.round(-angle / angleStep), garments.length);
    onSelect(garments[nextIndex].id);
  }, [angleStep, garments, onSelect]);

  const queueSnap = useCallback(() => {
    if (snapTimer.current) clearTimeout(snapTimer.current);
    snapTimer.current = setTimeout(() => {
      const snapped = Math.round(targetRotation.get() / angleStep) * angleStep;
      targetRotation.set(snapped);
      updateSelection(snapped);
    }, reducedMotion ? 0 : 150);
  }, [angleStep, reducedMotion, targetRotation, updateSelection]);

  const step = useCallback((direction: number) => {
    if (!garments.length) return;
    const nextAngle = targetRotation.get() - direction * angleStep;
    targetRotation.set(nextAngle);
    updateSelection(nextAngle);
    queueSnap();
  }, [angleStep, garments.length, queueSnap, targetRotation, updateSelection]);

  function handleWheel(event: WheelEvent<HTMLDivElement>) {
    const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (Math.abs(delta) < 0.5) return;

    event.preventDefault();
    const modeScale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stageSize.height : 1;
    const normalized = Math.max(-120, Math.min(120, delta * modeScale));
    const nextAngle = targetRotation.get() - normalized * 0.0012;
    targetRotation.set(nextAngle);
    updateSelection(nextAngle);
    queueSnap();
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

  const radiusX = Math.max(92, Math.min(stageSize.width * 0.285, 430));
  const radiusY = Math.max(128, Math.min(stageSize.height * 0.34, 286));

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
      <div className={styles.circleOrbit} aria-hidden="true" />

      <motion.div
        className={styles.circleDragSurface}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.12}
        onDragEnd={(_, info) => {
          if (Math.abs(info.offset.x) < 36) return;
          const travel = Math.max(-180, Math.min(180, info.offset.x + info.velocity.x * 0.08));
          const nextAngle = targetRotation.get() + travel * 0.0032;
          targetRotation.set(nextAngle);
          updateSelection(nextAngle);
          queueSnap();
        }}
        aria-hidden="true"
      />

      <ol className={styles.circleList} aria-label="Garments">
        {garments.map((garment, index) => {
          const archiveIndex = archive.findIndex((item) => item.id === garment.id);

          return (
            <CircleGarmentItem
              key={garment.id}
              garment={garment}
              archiveIndex={archiveIndex}
              index={index}
              length={garments.length}
              radiusX={radiusX}
              radiusY={radiusY}
              rotation={renderedRotation}
              reducedMotion={reducedMotion}
              isActive={index === activeIndex}
            />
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
