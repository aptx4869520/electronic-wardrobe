"use client";

import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { Component, useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  CanvasTexture,
  DoubleSide,
  FrontSide,
  PlaneGeometry,
  SRGBColorSpace,
  TextureLoader,
  type Group,
  type Texture,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { advanceSway, createSwayState, releaseSway } from "@/features/presentation-3d/sway-motion";
import { MOTION } from "@/lib/config/motion";

// Shared building blocks for the garment and look 3D viewers (ADR 0010).

const TURNTABLE = MOTION.turntable;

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

export interface GarmentCardProps {
  readonly frontSrc: string;
  readonly backSrc: string;
  readonly scale?: number;
  readonly position?: readonly [number, number, number];
}

// A double-sided garment card: front cutout on one face, back cutout on the other.
export function GarmentCard({ frontSrc, backSrc, scale = 1, position = [0, 0, 0] }: GarmentCardProps) {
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
    <group position={[...position]} scale={scale}>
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

// A soft elliptical shadow drawn once into a small canvas, so cards read as standing on a floor.
export function FloorShadow({ y, width = 0.9 }: { readonly y: number; readonly width?: number }) {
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
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} scale={[width, width * 0.36, 1]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} side={DoubleSide} toneMapped={false} />
    </mesh>
  );
}

// Zoom only: three's OrbitControls with rotation turned off. The garment itself turns (SwayRig),
// so the camera stays at eye level and a card is never left resting edge-on.
export interface TurntableFit {
  readonly height: number;
  readonly width: number;
  readonly padding: number;
}

// When `fit` is given, the camera is placed so a subject of that size fills the canvas with padding,
// for both its height and its width at the canvas's aspect ratio. Without it, the camera keeps the
// distance set on the Canvas.
export function TurntableControls({ fit }: { readonly fit?: TurntableFit }) {
  const camera = useThree((state) => state.camera);
  const element = useThree((state) => state.gl.domElement);
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height));
  const fitHeight = fit?.height;
  const fitWidth = fit?.width;
  const fitPadding = fit?.padding;
  const controlsRef = useRef<OrbitControls | null>(null);

  useEffect(() => {
    if (fitHeight !== undefined && fitWidth !== undefined && fitPadding !== undefined && "fov" in camera) {
      const halfFov = (camera.fov * Math.PI) / 360;
      const byHeight = fitHeight / 2 / Math.tan(halfFov);
      const byWidth = fitWidth / 2 / (Math.tan(halfFov) * aspect);
      camera.position.set(0, 0, Math.max(byHeight, byWidth) * fitPadding);
      camera.lookAt(0, 0, 0);
    }

    const controls = new OrbitControls(camera, element);
    controls.enableRotate = false;
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = camera.position.length() * TURNTABLE.minZoomRatio;
    controls.maxDistance = camera.position.length() * TURNTABLE.maxZoomRatio;
    controlsRef.current = controls;
    return () => {
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, element, aspect, fitHeight, fitWidth, fitPadding]);

  useFrame(() => controlsRef.current?.update());

  return null;
}

// Turns its children around the vertical axis: a gentle idle sway either side of the side facing
// the viewer, drag to turn, release past a quarter turn (or tap) to flip to the other side. The
// rest positions are only ever front-on or back-on, so a flat card never rests edge-on.
export function SwayRig({
  reducedMotion,
  children,
}: {
  readonly reducedMotion: boolean;
  readonly children: ReactNode;
}) {
  const group = useRef<Group>(null);
  const element = useThree((state) => state.gl.domElement);
  const motion = useRef(createSwayState(reducedMotion));
  const pointer = useRef({ id: -1, startX: 0, startOffset: 0, travelled: 0 });

  useEffect(() => {
    const state = motion.current;
    const drag = pointer.current;

    function onDown(event: PointerEvent) {
      if (drag.id !== -1 || (event.pointerType === "mouse" && event.button !== 0)) return;
      drag.id = event.pointerId;
      drag.startX = event.clientX;
      drag.startOffset = state.offset;
      drag.travelled = 0;
      state.swayWeight = 0;
      element.setPointerCapture(event.pointerId);
    }

    function onMove(event: PointerEvent) {
      if (event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.startX;
      drag.travelled = Math.max(drag.travelled, Math.abs(dx));
      state.offset = drag.startOffset + dx * TURNTABLE.dragRadiansPerPixel;
    }

    function onUp(event: PointerEvent) {
      if (event.pointerId !== drag.id) return;
      drag.id = -1;
      if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
      releaseSway(state, drag.travelled, performance.now(), TURNTABLE, reducedMotion);
    }

    element.addEventListener("pointerdown", onDown);
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("pointercancel", onUp);
    return () => {
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("pointercancel", onUp);
    };
  }, [element, reducedMotion]);

  useFrame((_, delta) => {
    const state = motion.current;
    if (!group.current) return;
    group.current.rotation.y = pointer.current.id === -1
      ? advanceSway(state, delta, performance.now(), TURNTABLE, reducedMotion)
      : state.side + state.offset;
  });

  return <group ref={group}>{children}</group>;
}

// Texture or WebGL failures inside the canvas fall back to the 2D view instead of breaking the page.
export class ViewerErrorBoundary extends Component<
  { readonly fallback: ReactNode; readonly children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}
