"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import { Suspense, use, useMemo, useRef } from "react";
import {
  CatmullRomCurve3,
  DoubleSide,
  TubeGeometry,
  Vector3,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
} from "three";
import { loadRelief } from "@/features/presentation-3d/relief/load-relief";
import type { ReliefSource } from "@/features/presentation-3d/relief/relief-source";
import { supportsWebGL, ViewerErrorBoundary } from "@/features/presentation-3d/components/turntable-parts";
import { MOTION } from "@/lib/config/motion";

const RAIL = MOTION.wardrobe;
const RAIL_Y = 0.55; // the rail sits this high in the scene; garments hang below it

// The rail's sideways offset for a scroll share: the first garment reaches the centre once the
// doors are open, and the rail carries on until the last one has.
export function railOffset(progress: number, count: number): number {
  const t = (progress - RAIL.firstCentredAt) / (RAIL.railEndsAt - RAIL.firstCentredAt);
  return -Math.min(1, Math.max(0, t)) * (count - 1) * RAIL.spacing;
}

function matte(root: Object3D) {
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      (material as MeshStandardMaterial).side = DoubleSide;
    }
  });
}

// A wire hanger drawn as one closed loop: the hook over the rail, down the neck, out along both
// shoulders and back across the bottom bar, with rounded bends.
const HANGER_BAR_Y = -0.15;
const HANGER_NECK_Y = -0.055;
const HANGER_PATH = new CatmullRomCurve3(
  [
    [-0.024, -0.012], [-0.03, 0.006], [-0.018, 0.026], [0, 0.032], [0.018, 0.026], [0.03, 0.006],
    [0.022, -0.016], [0.006, -0.03], [0, -0.05], // hook, then the neck
    [0.07, -0.08], [0.16, -0.118], [0.205, -0.138], [0.2, HANGER_BAR_Y], // right shoulder to its end
    [0.1, HANGER_BAR_Y], [0, HANGER_BAR_Y], [-0.1, HANGER_BAR_Y], // the bar
    [-0.2, HANGER_BAR_Y], [-0.205, -0.138], [-0.16, -0.118], [-0.07, -0.08], [0, -0.05], // left shoulder back to the neck
  ].map(([x, y]) => new Vector3(x, y, 0)),
  false,
  "centripetal",
);

function Hanger() {
  const geometry = useMemo(() => new TubeGeometry(HANGER_PATH, 160, 0.0045, 8, false), []);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color="#8a857c" metalness={0.65} roughness={0.32} />
    </mesh>
  );
}

function HangingGarment({ source, index }: { readonly source: ReliefSource; readonly index: number }) {
  const relief = use(loadRelief(source));
  const scene = useMemo(() => {
    matte(relief);
    return relief;
  }, [relief]);
  const height = source.height ?? 0.7;
  return (
    <group position={[index * RAIL.spacing, 0, 0]} name={`garment-${index}`}>
      <Hanger />
      {/* The relief is built standing on y = 0. Its top sits at the hanger's neck, so the
          shoulders hide inside the garment as on a real hanger and only the hook shows. */}
      <group position={[0, HANGER_NECK_Y - height, 0]}>
        <primitive object={scene} />
      </group>
    </group>
  );
}

function Rail({ sources, progress }: { readonly sources: readonly ReliefSource[]; readonly progress: MotionValue<number> }) {
  const rail = useRef<Group>(null);
  useFrame(({ clock }) => {
    const group = rail.current;
    if (!group) return;
    const offset = railOffset(progress.get(), sources.length);
    group.position.x = offset;
    // Each garment turns away as it leaves the centre, like hangers on a curved rail, and
    // sways a little so the relief reads as 3D even while the page is still.
    group.children.forEach((child) => {
      if (!child.name.startsWith("garment-")) return;
      const distance = child.position.x + offset;
      const turn = Math.max(-RAIL.maxTurn, Math.min(RAIL.maxTurn, -distance * RAIL.turnPerMetre));
      const sway = Math.sin(clock.elapsedTime * RAIL.swaySpeed * Math.PI * 2 + child.position.x) * RAIL.swayAmplitude;
      child.rotation.y = turn + sway;
    });
  });
  const length = (sources.length + 6) * RAIL.spacing;
  return (
    <group position={[0, RAIL_Y, 0]}>
      <group ref={rail}>
        <mesh position={[(sources.length - 1) * RAIL.spacing / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.012, length, 16]} />
          <meshStandardMaterial color="#9c968c" metalness={0.7} roughness={0.3} />
        </mesh>
        {sources.map((source, index) => (
          <Suspense key={source.key} fallback={null}>
            <HangingGarment source={source} index={index} />
          </Suspense>
        ))}
      </group>
    </group>
  );
}

// Keeps about 1.7 hangers' width in view on narrow screens; wide screens use the base distance.
// Set in the frame loop, where three.js objects are meant to be changed.
function CameraFit() {
  useFrame(({ camera, size }) => {
    if (!("fov" in camera)) return;
    const aspect = size.width / Math.max(1, size.height);
    const halfWidth = (RAIL.spacing * 1.7) / 2;
    const distance = Math.max(3.6, halfWidth / (Math.tan((camera.fov * Math.PI) / 360) * aspect));
    if (Math.abs(camera.position.z - distance) > 1e-3) camera.position.z = distance;
  });
  return null;
}

export interface WardrobeRailProps {
  readonly sources: readonly ReliefSource[];
  readonly progress: MotionValue<number>;
  readonly label: string;
}

// The garments of the demo wardrobe hanging on a rail inside the opened wardrobe (ADR 0029).
export default function WardrobeRail({ sources, progress, label }: WardrobeRailProps) {
  if (!supportsWebGL()) return null;
  return (
    <div role="img" aria-label={label} style={{ position: "absolute", inset: 0 }}>
      <ViewerErrorBoundary fallback={null}>
        <Canvas
          flat
          dpr={[1, MOTION.media.maxDevicePixelRatio]}
          gl={{ alpha: true, antialias: true }}
          camera={{ position: [0, -0.15, 3.6], fov: 32 }}
        >
          <hemisphereLight args={["#ffffff", "#b8b2a8", 1.5]} />
          <directionalLight position={[2.5, 4, 3]} intensity={1.5} />
          <directionalLight position={[-3, 2, -2.5]} intensity={0.5} />
          <CameraFit />
          <Rail sources={sources} progress={progress} />
        </Canvas>
      </ViewerErrorBoundary>
    </div>
  );
}
