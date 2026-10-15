"use client";

import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MeshStandardMaterial, type Material, type Mesh, type Object3D } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  garmentModelUrl,
  hiddenParts,
  lookGarments,
  mannequinUrl,
  type ModelBody,
  type ModelLook,
} from "@/features/model-studio/model-garments";
import { FloorShadow, supportsWebGL, ViewerErrorBoundary } from "@/features/presentation-3d/components/turntable-parts";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/model-studio/components/model-studio.module.css";

const STUDIO = MOTION.modelStudio;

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

const mannequinMaterial = new MeshStandardMaterial({ color: STUDIO.mannequinColor, roughness: 0.85, metalness: 0 });

function Mannequin({ body, look }: { readonly body: ModelBody; readonly look: ModelLook }) {
  const { scene } = useModel(mannequinUrl(body));
  const hidden = hiddenParts(look);

  useEffect(() => {
    for (const mesh of meshesOf(scene)) mesh.material = mannequinMaterial;
  }, [scene]);

  useEffect(() => {
    scene.traverse((child) => {
      if (child.name.startsWith("part_")) child.visible = !hidden.has(child.name as never);
    });
  }, [scene, hidden]);

  return <primitive object={scene} />;
}

// Generated garments carry baked lighting in their colour texture; render them as matte cloth.
function makeMatte(material: Material) {
  const standard = material as MeshStandardMaterial;
  if (!standard.isMeshStandardMaterial) return;
  standard.metalness = 0;
  standard.roughness = 1;
  standard.metalnessMap = null;
  standard.roughnessMap = null;
  standard.needsUpdate = true;
}

function Garment({ url, tuck }: { readonly url: string; readonly tuck: boolean }) {
  const { scene } = useModel(url);

  useEffect(() => {
    for (const mesh of meshesOf(scene)) {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.forEach(makeMatte);
    }
  }, [scene]);

  // A top worn under outerwear is drawn slightly slimmer so it stays inside the outer layer.
  const scale = tuck ? STUDIO.tuckedTopScale : 1;
  return (
    <group scale={[scale, 1, scale]}>
      <primitive object={scene} />
    </group>
  );
}

function StudioControls({ onInteract }: { readonly onInteract: () => void }) {
  const camera = useThree((state) => state.camera);
  const element = useThree((state) => state.gl.domElement);
  const controlsRef = useRef<OrbitControls | null>(null);

  useEffect(() => {
    const controls = new OrbitControls(camera, element);
    controls.target.set(0, STUDIO.targetHeight, 0);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = STUDIO.minDistance;
    controls.maxDistance = STUDIO.maxDistance;
    controls.minPolarAngle = STUDIO.minPolarAngle;
    controls.maxPolarAngle = STUDIO.maxPolarAngle;
    controls.autoRotate = true;
    controls.autoRotateSpeed = STUDIO.idleRotateSpeed;
    const stopIdle = () => {
      controls.autoRotate = false;
      onInteract();
    };
    controls.addEventListener("start", stopIdle);
    controlsRef.current = controls;
    return () => {
      controls.removeEventListener("start", stopIdle);
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, element, onInteract]);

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
  readonly body: ModelBody;
  readonly look: ModelLook;
  readonly onLoadingChange: (loading: boolean) => void;
  readonly onInteract: () => void;
  readonly fallback: ReactNode;
}

export default function ModelStage({ body, look, onLoadingChange, onInteract, fallback }: ModelStageProps) {
  const [webgl] = useState(supportsWebGL);
  const pending = useRef(0);
  const report = useMemo(() => (delta: number) => {
    pending.current += delta;
    onLoadingChange(pending.current > 0);
  }, [onLoadingChange]);
  const garments = lookGarments(look);

  if (!webgl) return <>{fallback}</>;

  return (
    <div className={styles.stage3d}>
      <ViewerErrorBoundary fallback={fallback}>
        <Canvas
          flat
          dpr={[1, MOTION.media.maxDevicePixelRatio]}
          gl={{ alpha: true, antialias: true }}
          camera={{ position: [0, STUDIO.cameraHeight, STUDIO.cameraDistance], fov: STUDIO.fov }}
        >
          <hemisphereLight args={["#ffffff", "#b8b2a8", 1.5]} />
          <directionalLight position={[2.5, 4, 3]} intensity={1.6} />
          <directionalLight position={[-3, 2, -2.5]} intensity={0.6} />
          <Suspense fallback={<Pending onChange={report} />}>
            <Mannequin body={body} look={look} />
          </Suspense>
          {garments.map((garment) => (
            <Suspense key={`${body}-${garment.id}`} fallback={<Pending onChange={report} />}>
              <Garment
                url={garmentModelUrl(body, garment)}
                tuck={garment.slot === "top" && Boolean(look.outer)}
              />
            </Suspense>
          ))}
          <FloorShadow y={0.002} width={0.9} />
          <StudioControls onInteract={onInteract} />
        </Canvas>
      </ViewerErrorBoundary>
    </div>
  );
}
