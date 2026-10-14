"use client";

import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  CanvasTexture,
  DoubleSide,
  FrontSide,
  PlaneGeometry,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/presentation-3d/components/presentation-3d.module.css";

const TURNTABLE = MOTION.turntable;

export interface GarmentTurntableProps {
  readonly frontSrc: string;
  readonly backSrc: string;
  readonly label: string;
  readonly reducedMotion: boolean;
  // Shown while textures load, when they fail, and when WebGL is unavailable.
  readonly fallback: ReactNode;
}

// A 1 × 1 plane bent so its centre bulges toward +z. `direction` -1 bends the other way, which a
// back face needs: rotated 180° around Y it then bulges the same way as the front face.
function curvedPlane(curve: number, direction: 1 | -1): PlaneGeometry {
  const geometry = new PlaneGeometry(1, 1, 32, 1);
  const positions = geometry.attributes.position;
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index) * 2; // -1 … 1 across the card
    positions.setZ(index, direction * curve * (1 - x * x));
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function prepare(texture: Texture, anisotropy: number): Texture {
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

function GarmentCard({ frontSrc, backSrc }: { readonly frontSrc: string; readonly backSrc: string }) {
  const gl = useThree((state) => state.gl);
  const [front, back] = useLoader(TextureLoader, [frontSrc, backSrc]);
  const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const frontGeometry = useMemo(() => curvedPlane(TURNTABLE.cardCurve, 1), []);
  const backGeometry = useMemo(() => curvedPlane(TURNTABLE.cardCurve, -1), []);
  const halfGap = TURNTABLE.cardGap / 2;

  useEffect(() => {
    prepare(front, anisotropy);
    prepare(back, anisotropy);
  }, [front, back, anisotropy]);

  useEffect(() => () => {
    frontGeometry.dispose();
    backGeometry.dispose();
  }, [frontGeometry, backGeometry]);

  return (
    <group>
      {/* Unlit materials keep the photographed colours exact; alphaTest cuts the transparent background. */}
      <mesh geometry={frontGeometry} position={[0, 0, halfGap]}>
        <meshBasicMaterial map={front} side={FrontSide} alphaTest={0.5} toneMapped={false} />
      </mesh>
      <mesh geometry={backGeometry} position={[0, 0, -halfGap]} rotation={[0, Math.PI, 0]}>
        <meshBasicMaterial map={back} side={FrontSide} alphaTest={0.5} toneMapped={false} />
      </mesh>
    </group>
  );
}

// A soft elliptical shadow drawn once into a small canvas, so the card reads as standing on a floor.
function FloorShadow() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext("2d");
    if (context) {
      const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
      gradient.addColorStop(0, `rgba(0, 0, 0, ${TURNTABLE.shadowOpacity})`);
      gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
      context.fillStyle = gradient;
      context.fillRect(0, 0, 128, 128);
    }
    return new CanvasTexture(canvas);
  }, []);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.52, 0]} scale={[0.9, 0.32, 1]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} side={DoubleSide} toneMapped={false} />
    </mesh>
  );
}

// three's own OrbitControls, driven by the render loop. Auto-rotation pauses while the member drags
// and resumes after a short idle period; reduced motion turns it off entirely.
function TurntableControls({ reducedMotion }: { readonly reducedMotion: boolean }) {
  const camera = useThree((state) => state.camera);
  const element = useThree((state) => state.gl.domElement);
  const controlsRef = useRef<OrbitControls | null>(null);
  const resumeAt = useRef(0);

  useEffect(() => {
    const controls = new OrbitControls(camera, element);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = TURNTABLE.minDistance;
    controls.maxDistance = TURNTABLE.maxDistance;
    controls.minPolarAngle = TURNTABLE.minPolarAngle;
    controls.maxPolarAngle = TURNTABLE.maxPolarAngle;
    controls.autoRotateSpeed = TURNTABLE.autoRotateSpeed;
    controls.autoRotate = !reducedMotion;

    const pause = () => {
      controls.autoRotate = false;
      resumeAt.current = Number.POSITIVE_INFINITY;
    };
    const scheduleResume = () => {
      resumeAt.current = performance.now() + TURNTABLE.autoRotateResumeDelay * 1000;
    };
    controls.addEventListener("start", pause);
    controls.addEventListener("end", scheduleResume);
    controlsRef.current = controls;
    return () => {
      controls.removeEventListener("start", pause);
      controls.removeEventListener("end", scheduleResume);
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, element, reducedMotion]);

  useFrame(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (!reducedMotion && !controls.autoRotate && performance.now() >= resumeAt.current) {
      controls.autoRotate = true;
    }
    controls.update();
  });

  return null;
}

// Texture or WebGL failures inside the canvas fall back to the 2D image instead of breaking the page.
class ViewerErrorBoundary extends Component<{ readonly fallback: ReactNode; readonly children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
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
    <div className={styles.turntable} role="img" aria-label={`${label}, 3D view. Drag to rotate.`}>
      <ViewerErrorBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <Canvas
            flat
            dpr={[1, MOTION.media.maxDevicePixelRatio]}
            gl={{ alpha: true, antialias: true }}
            camera={{ position: [0, 0, TURNTABLE.cameraDistance], fov: 30 }}
          >
            <GarmentCard frontSrc={frontSrc} backSrc={backSrc} />
            <FloorShadow />
            <TurntableControls reducedMotion={reducedMotion} />
          </Canvas>
        </Suspense>
      </ViewerErrorBoundary>
      <p className={styles.hint} aria-hidden="true">Drag to rotate</p>
    </div>
  );
}
