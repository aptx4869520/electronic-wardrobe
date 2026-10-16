"use client";

import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DoubleSide, type Material, type Mesh, type MeshStandardMaterial, type Object3D } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { garmentModelUrl, LAYER, lookGarments, type ModelLook } from "@/features/model-studio/model-garments";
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

function Garment({ url, layer }: { readonly url: string; readonly layer: number }) {
  const { scene } = useModel(url);

  useEffect(() => {
    for (const mesh of meshesOf(scene)) {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) dress(material, layer);
    }
  }, [scene, layer]);

  return <primitive object={scene} />;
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
  readonly look: ModelLook;
  readonly onLoadingChange: (loading: boolean) => void;
  readonly onInteract: () => void;
  readonly fallback: ReactNode;
}

export default function ModelStage({ look, onLoadingChange, onInteract, fallback }: ModelStageProps) {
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
          {garments.map((garment) => {
            const url = garmentModelUrl(garment, look);
            return (
              <Suspense key={url} fallback={<Pending onChange={report} />}>
                <Garment url={url} layer={LAYER[garment.slot]} />
              </Suspense>
            );
          })}
          {garments.length > 0 && <FloorShadow y={0.002} width={0.9} />}
          <StudioControls onInteract={onInteract} />
        </Canvas>
      </ViewerErrorBoundary>
    </div>
  );
}
