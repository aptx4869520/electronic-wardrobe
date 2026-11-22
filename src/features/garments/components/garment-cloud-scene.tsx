"use client";

import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { cloudPoint, cloudRadius, cloudRanks, cloudSize } from "@/features/garments/cloud-layout";
import type { Garment } from "@/features/garments/types";
import { MOTION } from "@/lib/config/motion";

// The Closet's cloud (ADR 0073): every piece's cut-out image floats in space, always facing the
// viewer. The wrapper owns the input (drag to turn, wheel or pinch to come closer) and writes the
// wanted view into `view`; this scene eases towards it every frame.

export interface CloudView {
  yaw: number;
  pitch: number;
  // 0 = far away (the whole cloud), 1 = inside it.
  zoom: number;
  // Set while the pointer is dragging, so a drag never counts as a click.
  dragged: boolean;
  // Last input time; the cloud drifts slowly after a few idle seconds.
  touchedAt: number;
  // Pixels at the bottom of the stage kept clear of the cloud: the Add button or the demo notice.
  reserve: number;
}

interface SceneProps {
  readonly garments: readonly Garment[];
  readonly view: MutableRefObject<CloudView>;
  readonly highlightedId: string | null;
  readonly onHover: (id: string | null) => void;
  readonly onPick: (id: string) => void;
}

const DRIFT_DELAY_MS = 2500;
const DRIFT_SPEED = 0.05; // radians per second

function damp(current: number, target: number, rate: number, delta: number) {
  return THREE.MathUtils.damp(current, target, rate, delta);
}

// The texture source: members' pictures are signed Storage URLs already sized on upload, so they are
// used as they are (as GarmentImage does); local pictures such as the demo cutouts (2 MB PNGs) go
// through the Next.js optimizer at 1080px, the width the grid's largest picture uses.
export function cloudTextureUrl(src: string): string {
  if (/^https?:\/\//.test(src) || src.startsWith("data:") || src.startsWith("/_next/image")) return src;
  return `/_next/image?url=${encodeURIComponent(src)}&w=1080&q=75`;
}

function Piece({ garment, rank, count, facing, highlighted, onHover, onPick, view }: {
  readonly garment: Garment; readonly rank: number; readonly count: number; readonly facing: THREE.Quaternion;
  readonly highlighted: boolean; readonly onHover: (id: string | null) => void;
  readonly onPick: (id: string) => void; readonly view: MutableRefObject<CloudView>;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const [hovered, setHovered] = useState(false);
  const point = useMemo(() => cloudPoint(garment.id, rank, count), [garment.id, rank, count]);
  const size = cloudSize(garment.category);

  useEffect(() => {
    let live = true; let loaded: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(cloudTextureUrl(garment.imageUrl), (value) => {
      value.colorSpace = THREE.SRGBColorSpace;
      value.anisotropy = 4;
      loaded = value;
      if (live) setTexture(value); else value.dispose();
    }, undefined, () => undefined); // A piece whose image cannot load is simply left out.
    return () => { live = false; loaded?.dispose(); };
  }, [garment.imageUrl]);

  useFrame((_, delta) => {
    const item = mesh.current;
    if (!item) return;
    item.quaternion.copy(facing);
    // Every piece starts at the centre and drifts out to its place; a new filter moves pieces there too.
    item.position.x = damp(item.position.x, point.x, 2.4, delta);
    item.position.y = damp(item.position.y, point.y, 2.4, delta);
    item.position.z = damp(item.position.z, point.z, 2.4, delta);
    const target = hovered || highlighted ? 1.18 : 1;
    const next = damp(item.userData.grow ?? 1, target, 10, delta);
    item.userData.grow = next;
    const image = texture?.image as { width?: number; height?: number } | undefined;
    const aspect = image?.width && image.height ? image.width / image.height : 1;
    item.scale.set(size * aspect * next, size * next, 1);
  });

  if (!texture) return null;
  return (
    <mesh
      ref={mesh}
      onPointerOver={(event: ThreeEvent<PointerEvent>) => { event.stopPropagation(); setHovered(true); onHover(garment.id); }}
      onPointerOut={() => { setHovered(false); onHover(null); }}
      onClick={(event: ThreeEvent<MouseEvent>) => { event.stopPropagation(); if (!view.current.dragged) onPick(garment.id); }}
    >
      <planeGeometry args={[1, 1]} />
      {/* Unlit, so the photo keeps its own colours; alphaTest keeps transparent edges out of depth. */}
      <meshBasicMaterial map={texture} transparent alphaTest={0.08} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

function Cloud({ garments, view, highlightedId, onHover, onPick }: SceneProps) {
  const group = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const fog = useRef<THREE.Fog>(null);
  const [fogColor] = useState(() => (typeof document === "undefined" ? "" : getComputedStyle(document.documentElement).getPropertyValue("--color-canvas").trim()) || "#f1efe9");
  const radius = cloudRadius(garments.length);
  const ranks = useMemo(() => cloudRanks(garments), [garments]);
  const facing = useMemo(() => new THREE.Quaternion(), []);
  // `drift` is the slow idle turn, added on top of the yaw the viewer chose.
  const eased = useRef({ yaw: 0, pitch: -0.12, zoom: 0, drift: 0 });

  useFrame((state, delta) => {
    const cloud = group.current;
    if (!cloud) return;
    const wanted = view.current;
    const now = eased.current;
    if (performance.now() - wanted.touchedAt > DRIFT_DELAY_MS) now.drift += DRIFT_SPEED * delta;
    now.yaw = damp(now.yaw, wanted.yaw + now.drift, 6, delta);
    now.pitch = damp(now.pitch, wanted.pitch, 6, delta);
    now.zoom = damp(now.zoom, wanted.zoom, 5, delta);

    // Coming closer also loosens the cloud, so the pieces open up around the viewer.
    cloud.scale.setScalar(1 + now.zoom * 0.35);
    cloud.rotation.set(now.pitch, now.yaw, 0, "YXZ");
    // The picture is drawn as the top of a taller frame, so the cloud's centre sits in the middle of the
    // space above the reserved strip and the strip (the Add button) stays clear.
    const camera3d = state.camera as THREE.PerspectiveCamera;
    const { width, height } = state.size;
    const reserve = Math.min(Math.max(0, wanted.reserve), height * 0.4);
    const fullHeight = height + reserve;
    if (camera3d.view?.offsetY !== reserve || camera3d.view?.fullHeight !== fullHeight || camera3d.view?.width !== width) {
      camera3d.aspect = width / fullHeight;
      camera3d.setViewOffset(width, fullHeight, 0, reserve, width, height);
      camera3d.updateProjectionMatrix();
    }
    // Far enough that the whole cloud (pieces' own size included) fits the width and the space above
    // the strip; nearer pieces look larger, hence the extra depth margin.
    const halfTan = Math.tan(THREE.MathUtils.degToRad(camera3d.fov) / 2);
    const fitWidth = ((radius * 1.1 + 0.5) * fullHeight) / (Math.max(1, width) * halfTan) + radius * 0.3;
    const fitHeight = ((radius * 0.8 + 0.5) * fullHeight) / (Math.max(1, height - reserve) * halfTan) + radius * 0.3;
    const far = Math.max(radius * 2.4, fitWidth, fitHeight);
    const distance = THREE.MathUtils.lerp(far, far * 0.56, now.zoom);
    state.camera.position.set(0, 0, distance);
    state.camera.lookAt(0, 0, 0);
    // The back of the cloud fades into the page; coming closer keeps a little more of it clear.
    if (fog.current) {
      fog.current.near = Math.max(0.1, distance - radius * 0.2);
      fog.current.far = distance + radius * (1.6 + now.zoom * 0.6);
    }

    // Each piece faces the camera: undo the cloud's turn, then take the camera's.
    facing.copy(cloud.quaternion).invert().multiply(camera.quaternion);
  });

  return (
    <>
    {/* Far pieces fade into the page's own background, which gives the cloud its depth. */}
    <fog ref={fog} attach="fog" args={[fogColor, 1, 10]} />
    <group ref={group}>
      {garments.map((garment) => (
        <Piece key={garment.id} garment={garment} rank={ranks.get(garment.id) ?? 0} count={garments.length} facing={facing}
          highlighted={garment.id === highlightedId} onHover={onHover} onPick={onPick} view={view} />
      ))}
    </group>
    </>
  );
}

export default function GarmentCloudScene(props: SceneProps) {
  return (
    <Canvas
      flat
      dpr={[1, MOTION.media.maxDevicePixelRatio]}
      gl={{ alpha: true, antialias: true }}
      camera={{ position: [0, 0, 12], fov: 45, near: 0.05, far: 200 }}
      onPointerMissed={() => props.onHover(null)}
    >
      <Cloud {...props} />
    </Canvas>
  );
}
