import { Box3, Group, Vector3 } from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { loadRelief } from "@/features/presentation-3d/relief/load-relief";
import type { ReliefSource } from "@/features/presentation-3d/relief/relief-source";

// A garment's relief (built in the browser, ADR 0025) as a GLB for <model-viewer> (ADR 0042): at its
// real height in metres, centred, standing on the floor (y = 0) so AR places it on the ground.
export async function reliefGlbUrl(source: ReliefSource): Promise<string> {
  const relief = (await loadRelief(source)).clone(true);
  const box = new Box3().setFromObject(relief);
  const centre = box.getCenter(new Vector3());
  relief.position.set(-centre.x, -box.min.y, -centre.z);
  const scene = new Group();
  scene.add(relief);
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
  return URL.createObjectURL(new Blob([glb as ArrayBuffer], { type: "model/gltf-binary" }));
}
