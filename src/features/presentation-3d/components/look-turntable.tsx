"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef, useState, type ReactNode } from "react";
import type { Group } from "three";
import { garmentBackImageUrl } from "@/features/garments/garment-images";
import type { Garment } from "@/features/garments/types";
import {
  FloorShadow,
  GarmentCard,
  supportsWebGL,
  SwayRig,
  TurntableControls,
  ViewerErrorBoundary,
} from "@/features/presentation-3d/components/turntable-parts";
import { layoutLook, type LookLayoutItem } from "@/features/presentation-3d/look-layout";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/presentation-3d/components/presentation-3d.module.css";

const TURNTABLE = MOTION.turntable;

export interface LookTurntableProps {
  readonly garments: readonly Garment[];
  readonly reducedMotion: boolean;
  // Shown while textures load, when they fail, and when WebGL is unavailable.
  readonly fallback: ReactNode;
}

// One tier of the look. It bobs gently on its own phase; reduced motion keeps it still.
function FloatingTier({
  item,
  garment,
  reducedMotion,
}: {
  readonly item: LookLayoutItem;
  readonly garment: Garment;
  readonly reducedMotion: boolean;
}) {
  const group = useRef<Group>(null);

  useFrame(({ clock }) => {
    if (!group.current || reducedMotion) return;
    const phase = clock.elapsedTime * TURNTABLE.lookFloatSpeed * Math.PI * 2 + item.tier * 1.3;
    group.current.position.y = Math.sin(phase) * TURNTABLE.lookFloatAmplitude * item.scale;
  });

  return (
    <group ref={group}>
      <GarmentCard
        frontSrc={garment.imageUrl}
        backSrc={garmentBackImageUrl(garment)}
        scale={item.scale}
        position={item.position}
      />
    </group>
  );
}

export default function LookTurntable({ garments, reducedMotion, fallback }: LookTurntableProps) {
  // This module only renders on the client (loaded with ssr: false), so the check can run once here.
  const [webgl] = useState(supportsWebGL);
  const layout = useMemo(
    () => layoutLook(garments, { tierGap: TURNTABLE.lookTierGap, tierDepth: TURNTABLE.lookTierDepth }),
    [garments],
  );
  const byId = useMemo(() => new Map(garments.map((garment) => [garment.id, garment])), [garments]);

  if (!webgl) return <>{fallback}</>;

  const names = garments.map((garment) => garment.name).join(", ");

  return (
    <div className={styles.turntable} role="img" aria-label={`Look with ${names}, 3D view. Drag to turn, tap to see the back.`}>
      <ViewerErrorBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <Canvas
            flat
            dpr={[1, MOTION.media.maxDevicePixelRatio]}
            gl={{ alpha: true, antialias: true }}
            camera={{ position: [0, 0, TURNTABLE.cameraDistance], fov: 30 }}
          >
            <SwayRig reducedMotion={reducedMotion}>
              {layout.items.map((item) => {
                const garment = byId.get(item.id);
                return garment ? (
                  <FloatingTier key={item.id} item={item} garment={garment} reducedMotion={reducedMotion} />
                ) : null;
              })}
            </SwayRig>
            <FloorShadow y={layout.floorY} width={Math.min(1.1, layout.width)} />
            <TurntableControls
              fit={{ height: layout.height, width: layout.width, padding: TURNTABLE.lookFitPadding }}
            />
          </Canvas>
        </Suspense>
      </ViewerErrorBoundary>
      <p className={styles.hint} aria-hidden="true">Drag to turn · Tap to flip</p>
    </div>
  );
}
