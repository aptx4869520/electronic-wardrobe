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

// A plain wire hanger: one wire from the hook's tip, over the rail, down the neck to the middle of a
// straight bar the garment hangs from (like a "?" standing on a bar).
const BAR_Y = -0.09;
const NECK_Y = -0.05;
const RAIL_RADIUS = 0.012;
const WIRE = 0.004;

// The hook hangs over the rail as a real one does: from the neck up behind the rail, over its top
// and down in front to the tip. Seen along the rail its inside is a circle resting on the rail, so it
// never cuts through it. Its plane is turned HOOK_TURN from straight across the rail, so from the
// front it still shows its "?" shape. It stays still; only the hanger below the neck swivels.
const HOOK_RADIUS = 0.024;
const HOOK_TURN = (40 * Math.PI) / 180;
const HOOK_CENTRE_Y = RAIL_RADIUS + WIRE - HOOK_RADIUS;
const HOOK_PATH = new CatmullRomCurve3(
  [
    new Vector3(0, NECK_Y, 0),
    new Vector3(0, NECK_Y + 0.012, -0.008),
    // From behind the rail (0°), over its top (90°), to the tip in front (205°).
    ...[-25, 15, 50, 90, 130, 165, 205].map((degrees) => {
      const angle = (degrees * Math.PI) / 180;
      // z is front (+) to back (-) across the rail; x follows from the turned plane, which leaves the
      // distance to the rail's axis (from y and z only) unchanged.
      const z = -Math.cos(angle) * HOOK_RADIUS;
      return new Vector3(z * Math.tan(HOOK_TURN), HOOK_CENTRE_Y + Math.sin(angle) * HOOK_RADIUS, z);
    }),
  ],
  false,
  "centripetal",
);

function Hook() {
  const hook = useMemo(() => new TubeGeometry(HOOK_PATH, 64, WIRE, 8, false), []);
  return (
    <mesh geometry={hook}>
      <meshStandardMaterial color="#8a857c" metalness={0.6} roughness={0.35} />
    </mesh>
  );
}

// The part that swivels under the hook: the neck down to a straight bar.
function Hanger({ width }: { readonly width: number }) {
  return (
    <group>
      <mesh position={[0, (NECK_Y + BAR_Y) / 2, 0]}>
        <cylinderGeometry args={[WIRE, WIRE, NECK_Y - BAR_Y, 8]} />
        <meshStandardMaterial color="#8a857c" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, BAR_Y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.005, 0.005, width, 10]} />
        <meshStandardMaterial color="#8a857c" metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  );
}

// The garment's top edge, in its own space: how high it reaches, and the left and right ends and
// centre of the band just under it (a waistband, a collar and shoulders), where the hanger holds it.
function topEdge(root: Object3D) {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const points: Vector3[] = [];
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    const position = mesh.geometry.getAttribute("position");
    const toLocal = toRoot.clone().multiply(mesh.matrixWorld);
    for (let i = 0; i < position.count; i += 1) {
      points.push(new Vector3().fromBufferAttribute(position, i).applyMatrix4(toLocal));
    }
  });
  // Loops, not Math.max(...points): a relief has tens of thousands of vertices.
  let top = -Infinity;
  for (const point of points) top = Math.max(top, point.y);
  let left = Infinity;
  let right = -Infinity;
  for (const point of points) {
    if (point.y <= top - TOP_BAND) continue;
    left = Math.min(left, point.x);
    right = Math.max(right, point.x);
  }
  return { top, width: right - left, centre: (left + right) / 2 };
}

// The band under the top edge used to size the bar and centre the garment (metres).
const TOP_BAND = 0.06;

function HangingGarment({ source, index }: { readonly source: ReliefSource; readonly index: number }) {
  const relief = use(loadRelief(source));
  const scene = useMemo(() => {
    matte(relief);
    return relief;
  }, [relief]);
  const edge = useMemo(() => topEdge(scene), [scene]);
  return (
    <group position={[index * RAIL.spacing, 0, 0]} name={`garment-${index}`}>
      <Hook />
      {/* Everything below the neck turns about the hook's axis, like a hanger swivelling on its hook. */}
      <group name="swivel">
        <Hanger width={Math.min(0.42, edge.width * 0.9)} />
        {/* Its top edge rests on the bar, centred under the hook. */}
        <group position={[-edge.centre, BAR_Y + 0.004 - edge.top, 0]}>
          <primitive object={scene} />
        </group>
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
      const swivel = child.getObjectByName("swivel");
      if (swivel) swivel.rotation.y = turn + sway;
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
