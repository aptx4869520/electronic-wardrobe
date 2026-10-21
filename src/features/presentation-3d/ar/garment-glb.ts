import { Box3, CanvasTexture, FrontSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from "three";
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

// A life-size cut-out standee of a dressed look (ADR 0042 addendum): two thin cards, the front
// picture on one face and the back picture (or the front, mirrored) on the other, cut to the
// figure's outline. Unlike a relief it keeps the figure's true shape; it is flat seen side on.
const CARD_GAP = 0.006;

async function figureCanvas(url: string, mirror = false): Promise<HTMLCanvasElement> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The look's picture could not be loaded"));
    img.src = url;
  });
  const probe = document.createElement("canvas");
  probe.width = image.naturalWidth;
  probe.height = image.naturalHeight;
  const context = probe.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("No 2D canvas");
  context.drawImage(image, 0, 0);
  // Cropped to the figure, so its height in the picture becomes its height in the room.
  const { data, width, height } = context.getImageData(0, 0, probe.width, probe.height);
  let top = height, bottom = -1, left = width, right = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] < 128) continue;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      if (x < left) left = x;
      if (x > right) right = x;
    }
  }
  if (bottom < 0) throw new Error("The look's picture is empty");
  const canvas = document.createElement("canvas");
  canvas.width = right - left + 1;
  canvas.height = bottom - top + 1;
  const out = canvas.getContext("2d");
  if (!out) throw new Error("No 2D canvas");
  if (mirror) {
    out.translate(canvas.width, 0);
    out.scale(-1, 1);
  }
  out.drawImage(probe, left, top, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function standeeGlbUrl(input: { readonly front: string; readonly back?: string; readonly height: number }): Promise<string> {
  const front = await figureCanvas(input.front);
  const back = await figureCanvas(input.back ?? input.front, !input.back);
  const card = (canvas: HTMLCanvasElement, facing: 1 | -1) => {
    const width = (input.height * canvas.width) / canvas.height;
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    const material = new MeshStandardMaterial({ map, alphaTest: 0.5, transparent: false, roughness: 0.9, metalness: 0, side: FrontSide });
    const mesh = new Mesh(new PlaneGeometry(width, input.height), material);
    mesh.position.set(0, input.height / 2, (facing * CARD_GAP) / 2);
    if (facing === -1) mesh.rotation.y = Math.PI;
    return mesh;
  };
  const scene = new Group();
  scene.add(card(front, 1), card(back, -1));
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
  return URL.createObjectURL(new Blob([glb as ArrayBuffer], { type: "model/gltf-binary" }));
}
