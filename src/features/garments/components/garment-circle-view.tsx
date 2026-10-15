import { GarmentImage } from "@/features/garments/components/garment-image";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import type { Garment } from "@/features/garments/types";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/garments/components/closet.module.css";

interface GarmentCircleViewProps {
  readonly garments: readonly Garment[];
  readonly selectedId?: string;
  readonly onSelect: (garmentId: string) => void;
  readonly reducedMotion: boolean;
  readonly onOpen: (garment: Garment, trigger: HTMLButtonElement) => void;
  readonly interactionDisabled?: boolean;
}

interface StageSize {
  readonly width: number;
  readonly height: number;
}

const subscribeToHydration = () => () => undefined;

function wrapIndex(index: number, length: number) {
  return ((index % length) + length) % length;
}

// Server and client trig/float math can differ in the last bit, so the
// SSR-rendered orbit styles must be rounded or hydration sees a mismatch.
function roundStyle(value: number, digits: number) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

interface CircleGarmentItemProps {
  readonly garment: Garment;
  readonly index: number;
  readonly length: number;
  readonly radius: number;
  readonly rotation: MotionValue<number>;
  readonly hydrated: boolean;
  readonly reducedMotion: boolean;
  readonly isActive: boolean;
  readonly onOpen: (garment: Garment, trigger: HTMLButtonElement) => void;
}

function CircleGarmentItem({
  garment,
  index,
  length,
  radius,
  rotation,
  hydrated,
  reducedMotion,
  isActive,
  onOpen,
}: CircleGarmentItemProps) {
  const baseAngle = index * ((Math.PI * 2) / length);
  const x = useTransform(rotation, (value) => Math.cos(value + baseAngle) * radius);
  const y = useTransform(rotation, (value) => Math.sin(value + baseAngle) * radius);
  const depth = useTransform(rotation, (value) => (Math.cos(value + baseAngle) + 1) / 2);
  const scale = useTransform(depth, [0, 1], [0.66, 1]);
  const opacity = useTransform(depth, [0, 1], [0.38, 1]);
  const initialDepth = (Math.cos(baseAngle) + 1) / 2;
  const initialScale = 0.66 + initialDepth * 0.34;
  const initialOpacity = 0.38 + initialDepth * 0.62;

  return (
    <motion.li
      className={styles.circleItem}
      data-active={isActive}
      aria-current={isActive ? "true" : undefined}
      style={hydrated
        ? { x, y, scale, opacity, zIndex: isActive ? 30 : 12 }
        : {
            x: roundStyle(Math.cos(baseAngle) * radius, 2),
            y: roundStyle(Math.sin(baseAngle) * radius, 2),
            scale: roundStyle(initialScale, 4),
            opacity: roundStyle(initialOpacity, 4),
            zIndex: isActive ? 30 : 12,
          }}
    >
      <button
        className={styles.circleItemButton}
        type="button"
        aria-label={`Open ${garment.name}`}
        onClick={(event) => onOpen(garment, event.currentTarget)}
      >
        <motion.div
          className={`${styles.garmentAsset} ${styles.circleGarmentAsset}`}
          layoutId={`garment-asset-${garment.id}`}
          transition={reducedMotion
            ? { duration: 0 }
            : { duration: 0.52, ease: MOTION.easing.enter }}
        >
          <GarmentImage
            src={garment.imageUrl}
            alt=""
            fill
            priority={index < 4}
            sizes="(max-width: 700px) 36vw, 16vw"
          />
        </motion.div>
      </button>
    </motion.li>
  );
}

export function GarmentCircleView({
  garments,
  selectedId,
  onSelect,
  reducedMotion,
  onOpen,
  interactionDisabled = false,
}: GarmentCircleViewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const snapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [stageSize, setStageSize] = useState<StageSize>({ width: 960, height: 720 });
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const activeIndex = Math.max(0, garments.findIndex((garment) => garment.id === selectedId));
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
    }, reducedMotion ? 0 : 220);
  }, [angleStep, reducedMotion, targetRotation, updateSelection]);

  const step = useCallback((direction: number) => {
    if (!garments.length) return;
    const nextAngle = targetRotation.get() - direction * angleStep;
    targetRotation.set(nextAngle);
    updateSelection(nextAngle);
    queueSnap();
  }, [angleStep, garments.length, queueSnap, targetRotation, updateSelection]);

  const rotateFromWheel = useCallback((deltaX: number, deltaY: number, deltaMode: number) => {
    const delta = Math.abs(deltaY) > Math.abs(deltaX) ? deltaY : deltaX;
    if (Math.abs(delta) < 0.5) return;

    const modeScale = deltaMode === 1 ? 16 : deltaMode === 2 ? stageSize.height : 1;
    const normalized = Math.max(-120, Math.min(120, delta * modeScale));
    const nextAngle = targetRotation.get() - normalized * 0.0034;
    targetRotation.set(nextAngle);
    updateSelection(nextAngle);
    queueSnap();
  }, [queueSnap, stageSize.height, targetRotation, updateSelection]);

  useEffect(() => {
    if (interactionDisabled) return;

    function handleWindowWheel(event: globalThis.WheelEvent) {
      event.preventDefault();
      rotateFromWheel(event.deltaX, event.deltaY, event.deltaMode);
    }

    window.addEventListener("wheel", handleWindowWheel, { passive: false });
    return () => window.removeEventListener("wheel", handleWindowWheel);
  }, [interactionDisabled, rotateFromWheel]);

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
      targetRotation.set(0);
      updateSelection(0);
    }
    if (event.key === "End" && garments.at(-1)) {
      event.preventDefault();
      const endAngle = -(garments.length - 1) * angleStep;
      targetRotation.set(endAngle);
      updateSelection(endAngle);
    }
  }

  const radius = Math.max(132, Math.min(Math.min(stageSize.width, stageSize.height) * 0.33, 320));

  return (
    <motion.div
      className={styles.circleView}
      ref={stageRef}
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label="Circle garment view. Use arrow keys, mouse wheel, or drag to browse."
      onKeyDown={handleKeyDown}
      initial={reducedMotion ? false : { opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
      transition={{ duration: reducedMotion ? 0 : 0.26, ease: MOTION.easing.enter }}
    >
      <div
        className={styles.circleOrbit}
        style={{ width: radius * 2, height: radius * 2 }}
        aria-hidden="true"
      />

      <div
        className={styles.circleInteractionArea}
        style={{ width: radius * 2, height: radius * 2 }}
        aria-hidden="true"
      >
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
        />
      </div>

      <ol className={styles.circleList} aria-label="Garments">
        {garments.map((garment, index) => {
          return (
            <CircleGarmentItem
              key={garment.id}
              garment={garment}
              index={index}
              length={garments.length}
              radius={radius}
              rotation={renderedRotation}
              hydrated={hydrated}
              reducedMotion={reducedMotion}
              isActive={index === activeIndex}
              onOpen={onOpen}
            />
          );
        })}
      </ol>
    </motion.div>
  );
}
