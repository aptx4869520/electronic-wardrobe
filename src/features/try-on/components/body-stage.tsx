"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo } from "react";
import { BufferAttribute, BufferGeometry, Color, OrthographicCamera } from "three";
import { shapeBody, type BodyModel, type BodySpec } from "@/features/try-on/body/body-model";
import { FRAME_HEIGHT, FRAME_WIDTH, PX_PER_METRE, SOLE_Y } from "@/features/try-on/body/profile";

// The mannequin at a body's sizes, drawn by the GPU while a slider moves (ADR 0054 addendum): the
// sliders' model's mesh, moved on the CPU (a few milliseconds) and lit as the server's drawing is, in
// the same frame, so the look laid flat on it lines up when it comes.

// The try-on's frame in metres, the floor at 0 (the soles are drawn at y 975 of 1024).
const HALF_WIDTH = FRAME_WIDTH / 2 / PX_PER_METRE;
const BELOW_FLOOR = (FRAME_HEIGHT - SOLE_Y) / PX_PER_METRE;
const ABOVE_FLOOR = SOLE_Y / PX_PER_METRE;

// Anny's x across, y depth (nearer the camera smaller), z up, to three's x across, y up, z towards it.
function toThree(model: BodyModel, vertices: ArrayLike<number>, out: Float32Array) {
  let floor = Infinity;
  for (let i = 0; i < model.eggStart; i += 1) floor = Math.min(floor, vertices[i * 3 + 2]);
  for (let i = 0; i < model.jointsStart; i += 1) {
    out[i * 3] = vertices[i * 3];
    out[i * 3 + 1] = vertices[i * 3 + 2] - floor;
    out[i * 3 + 2] = -vertices[i * 3 + 1];
  }
}

function FrameCamera({ side }: { readonly side: "front" | "back" }) {
  const set = useThree((state) => state.set);
  const camera = useMemo(() => {
    // The view stays the try-on's frame however the canvas is sized (its box is 3:4 too).
    const ortho = new OrthographicCamera(-HALF_WIDTH, HALF_WIDTH, ABOVE_FLOOR, -BELOW_FLOOR, 0.01, 10);
    ortho.position.set(0, 0, side === "back" ? -3 : 3);
    ortho.lookAt(0, 0, 0);
    // Kept as set: react-three-fiber otherwise sizes an orthographic view to the canvas in pixels.
    Object.assign(ortho, { manual: true });
    return ortho;
  }, [side]);
  useLayoutEffect(() => {
    set({ camera });
  }, [camera, set]);
  return null;
}

function Mannequin({ model, body, settled, onMeasured }: {
  readonly model: BodyModel;
  readonly body: BodySpec;
  readonly settled: boolean;
  readonly onMeasured?: (measured: BodySpec) => void;
}) {
  const invalidate = useThree((state) => state.invalidate);
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(model.jointsStart * 3), 3));
    g.setIndex(new BufferAttribute(Uint32Array.from(model.faces), 1));
    return g;
  }, [model]);

  useLayoutEffect(() => {
    // Dragged: the table's guess; let go: corrected to the girths asked (as the server makes it).
    let vertices: ArrayLike<number>;
    if (settled) {
      const shaped = shapeBody(model, body);
      vertices = shaped.vertices;
      onMeasured?.(shaped.measured);
    } else {
      vertices = shapeBody(model, body, { refine: false }).vertices;
    }
    const position = geometry.getAttribute("position") as BufferAttribute;
    toThree(model, vertices, position.array as Float32Array);
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    invalidate();
  }, [geometry, model, body, settled, onMeasured, invalidate]);

  return (
    <mesh geometry={geometry}>
      {/* Diffuse-only plaster: no specular highlights on the legs. Geometry is faired separately. */}
      <meshLambertMaterial color={new Color("#f1f1f1")} />
    </mesh>
  );
}

export function BodyStage({ model, body, settled, onMeasured, className, side = "front" }: {
  readonly model: BodyModel;
  readonly body: BodySpec;
  readonly settled: boolean;
  // What the body measures once let go (a girth out of reach is the nearest it gets).
  readonly onMeasured?: (measured: BodySpec) => void;
  readonly className?: string;
  readonly side?: "front" | "back";
}) {
  return (
    // `flat`: no tone mapping, which greyed the white mannequin; it is lit to the server's brightness.
    <Canvas className={className} dpr={[1, 2]} gl={{ alpha: true, antialias: true }} frameloop="demand" flat>
      <FrameCamera side={side} />
      {/* As the server's drawing: a key from the front-left above, a fill from the right, light from above. */}
      <hemisphereLight args={["#ffffff", "#e4e4e4", 2.0]} />
      <directionalLight position={[-0.3, 0.52, side === "back" ? -0.8 : 0.8]} intensity={0.8} />
      <directionalLight position={[0.55, 0.15, side === "back" ? -0.75 : 0.75]} intensity={0.55} />
      <Mannequin model={model} body={body} settled={settled} onMeasured={onMeasured} />
    </Canvas>
  );
}
