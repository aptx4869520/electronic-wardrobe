"use client";

import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Box3,
  DoubleSide,
  Matrix4,
  Vector3,
  type Group,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  LAYER,
  STACK_GROUP,
  stackOutfit,
  type Extent,
  type ModelSlot,
  type StackGroup,
  type StagePiece,
} from "@/features/model-studio/model-garments";
import { loadRelief } from "@/features/presentation-3d/relief/load-relief";
import { RELIEF_CATEGORY, type ReliefSource } from "@/features/presentation-3d/relief/relief-source";
import { advanceSway, createSwayState, flipSway, limitDrag, releaseSway } from "@/features/presentation-3d/sway-motion";
import { FloorShadow, supportsWebGL, ViewerErrorBoundary } from "@/features/presentation-3d/components/turntable-parts";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/model-studio/components/model-stage.module.css";

const STUDIO = MOTION.modelStudio;
const SWAY = MOTION.turntable;

function useModel(url: string) {
  return useLoader(GLTFLoader, url, (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
}

function meshesOf(root: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  root.traverse((child) => {
    if ((child as Mesh).isMesh) meshes.push(child as Mesh);
  });
  return meshes;
}

// Garment textures are photos and generated colour with the lighting already in them: render them
// as matte cloth, from both sides so an opening never shows straight through to the background.
// Each layer is also drawn as if a few centimetres nearer the camera than the layer under it, so
// where an inner garment pokes slightly through an outer one, the outer one covers it.
function dress(material: Material, layer: number) {
  const standard = material as MeshStandardMaterial;
  if (!standard.isMeshStandardMaterial) return;
  standard.metalness = 0;
  standard.roughness = 1;
  standard.metalnessMap = null;
  standard.roughnessMap = null;
  standard.side = DoubleSide;
  const bias = layer * STUDIO.layerDepthStep;
  standard.onBeforeCompile = (shader) => {
    shader.uniforms.layerBias = { value: bias };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float layerBias;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 layerClip = projectionMatrix * vec4(mvPosition.xyz * (1.0 - layerBias / max(length(mvPosition.xyz), 0.001)), 1.0);
        gl_Position.z = layerClip.z / layerClip.w * gl_Position.w;`,
      );
  };
  standard.customProgramCacheKey = () => `garment-layer-${bias}`;
  standard.needsUpdate = true;
}

// The garment's bounds in its own model space, independent of where the stage has moved it.
function modelBounds(scene: Object3D): Box3 {
  scene.updateMatrixWorld(true);
  const toScene = new Matrix4().copy(scene.matrixWorld).invert();
  const box = new Box3();
  for (const mesh of meshesOf(scene)) {
    mesh.geometry.computeBoundingBox();
    const part = mesh.geometry.boundingBox?.clone();
    if (part) box.union(part.applyMatrix4(new Matrix4().multiplyMatrices(toScene, mesh.matrixWorld)));
  }
  return box;
}

interface GarmentProps {
  readonly pieceKey: string;
  readonly slot: ModelSlot;
  readonly scale: number;
  readonly lift: number;
  // Sideways and front-to-back shift, used to set a top and outerwear apart (ADR 0021).
  readonly shift: readonly [number, number];
  readonly onExtent: (key: string, extent: PieceExtent | null) => void;
}

// A garment's height range (for stacking) and width range (for laying pieces side by side).
interface PieceExtent extends Extent {
  readonly left: number;
  readonly right: number;
}

function ModelGarment({ url, ...props }: GarmentProps & { readonly url: string }) {
  const { scene } = useModel(url);
  return <Garment scene={scene} {...props} />;
}

// A member's garment, built in the browser from its cutouts and depth maps (ADR 0025).
function ReliefGarment({ source, ...props }: GarmentProps & { readonly source: ReliefSource }) {
  const scene = use(loadRelief(source));
  return <Garment scene={scene} {...props} />;
}

// A resized garment grows from its top edge (collar, waistband, bag handles); shoes from the floor.
function Garment({ scene, pieceKey, slot, scale, lift, shift, onExtent }: GarmentProps & { readonly scene: Object3D }) {
  const layer = LAYER[slot];
  const bounds = useMemo(() => modelBounds(scene), [scene]);
  const fromFloor = slot === "shoes";
  const pivot = useMemo(() => {
    const centre = bounds.getCenter(new Vector3());
    return new Vector3(centre.x, fromFloor ? bounds.min.y : bounds.max.y, centre.z);
  }, [bounds, fromFloor]);

  useEffect(() => {
    for (const mesh of meshesOf(scene)) {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) dress(material, layer);
    }
  }, [scene, layer]);

  useEffect(() => {
    const height = (bounds.max.y - bounds.min.y) * scale;
    const left = pivot.x + (bounds.min.x - pivot.x) * scale;
    const right = pivot.x + (bounds.max.x - pivot.x) * scale;
    onExtent(pieceKey, fromFloor
      ? { min: bounds.min.y, max: bounds.min.y + height, left, right }
      : { min: bounds.max.y - height, max: bounds.max.y, left, right });
    return () => onExtent(pieceKey, null);
  }, [pieceKey, bounds, pivot, scale, fromFloor, onExtent]);

  return (
    <group position={[pivot.x + shift[0], pivot.y + lift, pivot.z + shift[1]]} scale={scale}>
      <group position={[-pivot.x, -pivot.y, -pivot.z]}>
        <primitive object={scene} />
      </group>
    </group>
  );
}

// Turns the outfit like the wardrobe's cards: an idle sway either side of the side facing the
// viewer, a drag that stops short of the sides (generated garments are only reliable front and
// back), a tap or the Flip button to turn to the other side.
interface OutfitRigProps {
  readonly flips: number;
  readonly visible: boolean;
  readonly onInteract: () => void;
  readonly children: ReactNode;
}

function OutfitRig({ flips, visible, onInteract, children }: OutfitRigProps) {
  const group = useRef<Group>(null);
  const element = useThree((state) => state.gl.domElement);
  const motion = useRef(createSwayState());
  const pointer = useRef({ id: -1, startX: 0, startOffset: 0, travelled: 0 });
  const seenFlips = useRef(flips);

  useEffect(() => {
    if (flips === seenFlips.current) return;
    seenFlips.current = flips;
    flipSway(motion.current, performance.now(), SWAY);
  }, [flips]);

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
      onInteract();
    }

    function onMove(event: PointerEvent) {
      if (event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.startX;
      drag.travelled = Math.max(drag.travelled, Math.abs(dx));
      const wanted = drag.startOffset + dx * SWAY.dragRadiansPerPixel;
      state.offset = limitDrag(wanted, STUDIO.turnLimit);
      // Dragged all the way to the limit: carry on turning, the same way, to the other side.
      if (Math.abs(wanted) >= STUDIO.turnLimit) {
        drag.id = -1;
        if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
        flipSway(state, performance.now(), SWAY, wanted > 0 ? 1 : -1);
      }
    }

    function onUp(event: PointerEvent) {
      if (event.pointerId !== drag.id) return;
      drag.id = -1;
      if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
      releaseSway(state, drag.travelled, performance.now(), SWAY);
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
  }, [element, onInteract]);

  useFrame((_, delta) => {
    const state = motion.current;
    if (!group.current) return;
    group.current.rotation.y = pointer.current.id === -1
      ? advanceSway(state, delta, performance.now(), { ...SWAY, swayAmplitude: STUDIO.swayAmplitude })
      : state.side + state.offset;
  });

  return <group ref={group} visible={visible}>{children}</group>;
}

// Frames the stacked outfit, whatever its height, and lets the visitor zoom; turning is the rig's.
function StudioCamera({ height, onInteract }: { readonly height: number; readonly onInteract: () => void }) {
  const camera = useThree((state) => state.camera);
  const element = useThree((state) => state.gl.domElement);
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height));
  const controlsRef = useRef<OrbitControls | null>(null);

  useEffect(() => {
    const centre = height / 2;
    if ("fov" in camera) {
      const halfFov = (camera.fov * Math.PI) / 360;
      const byHeight = height / 2 / Math.tan(halfFov);
      const byWidth = STUDIO.frameWidth / 2 / (Math.tan(halfFov) * aspect);
      camera.position.set(0, centre, Math.max(byHeight, byWidth) * STUDIO.framePadding);
      camera.lookAt(0, centre, 0);
    }
    const controls = new OrbitControls(camera, element);
    controls.target.set(0, centre, 0);
    controls.enableRotate = false;
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = camera.position.distanceTo(controls.target) * STUDIO.minZoomRatio;
    controls.maxDistance = camera.position.distanceTo(controls.target) * STUDIO.maxZoomRatio;
    controls.addEventListener("start", onInteract);
    controlsRef.current = controls;
    return () => {
      controls.removeEventListener("start", onInteract);
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, element, aspect, height, onInteract]);

  useFrame(() => controlsRef.current?.update());
  return null;
}

// Reports while any model is still loading, so the page can show a quiet loading note.
function Pending({ onChange }: { readonly onChange: (delta: number) => void }) {
  useEffect(() => {
    onChange(1);
    return () => onChange(-1);
  }, [onChange]);
  return null;
}

export interface ModelStageProps {
  readonly pieces: readonly StagePiece[];
  readonly flips: number;
  readonly onLoadingChange: (loading: boolean) => void;
  readonly onInteract: () => void;
  readonly fallback: ReactNode;
}

export default function ModelStage({ pieces, flips, onLoadingChange, onInteract, fallback }: ModelStageProps) {
  const [webgl] = useState(supportsWebGL);
  const pending = useRef(0);
  const report = useMemo(() => (delta: number) => {
    pending.current += delta;
    onLoadingChange(pending.current > 0);
  }, [onLoadingChange]);
  const [extents, setExtents] = useState<Readonly<Record<string, PieceExtent>>>({});
  const onExtent = useCallback((key: string, extent: PieceExtent | null) => {
    setExtents((current) => {
      const next = { ...current };
      if (extent) next[key] = extent;
      else delete next[key];
      return next;
    });
  }, []);
  // With both a top (or dress) and outerwear, lay them side by side with a gap, sized from their
  // real widths, like a styled flat lay: both stay whole and never touch.
  const outer = pieces.find((piece) => piece.slot === "outer");
  const inner = pieces.find((piece) => piece.slot === "top" || piece.slot === "dress");
  const outerExtent = outer && extents[outer.key];
  const innerExtent = inner && extents[inner.key];
  const shiftOf = (piece: StagePiece): readonly [number, number] => {
    if (outerExtent && innerExtent && (piece === outer || piece === inner)) {
      const innerWidth = innerExtent.right - innerExtent.left;
      const start = -(innerWidth + STUDIO.pairGap + outerExtent.right - outerExtent.left) / 2;
      return piece === inner
        ? [start - innerExtent.left, 0]
        : [start + innerWidth + STUDIO.pairGap - outerExtent.left, 0];
    }
    // A demo bag's model is already placed beside the legs; a relief is built centred.
    return [piece.model.kind === "relief" ? RELIEF_CATEGORY[piece.model.source.category].beside ?? 0 : 0, 0];
  };

  const groupExtents: Partial<Record<StackGroup, Extent>> = {};
  for (const piece of pieces) {
    const extent = extents[piece.key];
    if (!extent) continue;
    const group = STACK_GROUP[piece.slot];
    const known = groupExtents[group];
    groupExtents[group] = known
      ? { min: Math.min(known.min, extent.min), max: Math.max(known.max, extent.max) }
      : extent;
  }
  const stack = stackOutfit(groupExtents, STUDIO.stackGap);
  // Pieces are placed from each other's sizes, so nothing is shown until every piece has reported
  // its size; otherwise the first frames show them all piled at the origin.
  const placed = pieces.every((piece) => extents[piece.key]);
  const frameHeight = Math.max(stack.top, STUDIO.minFrameHeight);

  if (!webgl) return <>{fallback}</>;

  return (
    <div className={styles.stage3d}>
      <ViewerErrorBoundary fallback={fallback}>
        <Canvas
          flat
          dpr={[1, MOTION.media.maxDevicePixelRatio]}
          gl={{ alpha: true, antialias: true }}
          camera={{ position: [0, 0.7, 4], fov: STUDIO.fov }}
        >
          <hemisphereLight args={["#ffffff", "#b8b2a8", 1.5]} />
          <directionalLight position={[2.5, 4, 3]} intensity={1.6} />
          <directionalLight position={[-3, 2, -2.5]} intensity={0.6} />
          <OutfitRig flips={flips} onInteract={onInteract} visible={placed}>
            {pieces.map((piece) => {
              const props = {
                pieceKey: piece.key,
                slot: piece.slot,
                scale: 1,
                lift: stack.lifts[STACK_GROUP[piece.slot]],
                shift: shiftOf(piece),
                onExtent,
              };
              return (
                <Suspense key={piece.key} fallback={<Pending onChange={report} />}>
                  {piece.model.kind === "glb"
                    ? <ModelGarment url={piece.model.url} {...props} />
                    : <ReliefGarment source={piece.model.source} {...props} />}
                </Suspense>
              );
            })}
          </OutfitRig>
          {placed && pieces.length > 0 && <FloorShadow y={0.002} width={0.9} />}
          <StudioCamera height={frameHeight} onInteract={onInteract} />
        </Canvas>
      </ViewerErrorBoundary>
    </div>
  );
}
