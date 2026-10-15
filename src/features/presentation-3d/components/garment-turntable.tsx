"use client";

import { Canvas } from "@react-three/fiber";
import { Suspense, useState, type ReactNode } from "react";
import {
  FloorShadow,
  GarmentCard,
  supportsWebGL,
  SwayRig,
  TurntableControls,
  ViewerErrorBoundary,
} from "@/features/presentation-3d/components/turntable-parts";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/presentation-3d/components/presentation-3d.module.css";

export interface GarmentTurntableProps {
  readonly frontSrc: string;
  readonly backSrc: string;
  readonly label: string;
  readonly reducedMotion: boolean;
  // Shown while textures load, when they fail, and when WebGL is unavailable.
  readonly fallback: ReactNode;
}

export default function GarmentTurntable({
  frontSrc,
  backSrc,
  label,
  reducedMotion,
  fallback,
}: GarmentTurntableProps) {
  // This module only renders on the client (loaded with ssr: false), so the check can run once here.
  const [webgl] = useState(supportsWebGL);

  if (!webgl) return <>{fallback}</>;

  return (
    <div className={styles.turntable} role="img" aria-label={`${label}, 3D view. Drag to turn, tap to see the other side.`}>
      <ViewerErrorBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <Canvas
            flat
            dpr={[1, MOTION.media.maxDevicePixelRatio]}
            gl={{ alpha: true, antialias: true }}
            camera={{ position: [0, 0, MOTION.turntable.cameraDistance], fov: 30 }}
          >
            <SwayRig reducedMotion={reducedMotion}>
              <GarmentCard frontSrc={frontSrc} backSrc={backSrc} />
            </SwayRig>
            <FloorShadow y={-0.52} />
            <TurntableControls />
          </Canvas>
        </Suspense>
      </ViewerErrorBoundary>
      <p className={styles.hint} aria-hidden="true">Drag to turn · Tap to flip</p>
    </div>
  );
}
