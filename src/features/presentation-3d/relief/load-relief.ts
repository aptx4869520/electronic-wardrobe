import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
} from "three";
import { bleedCutout, buildReliefMesh, type Plane } from "@/features/presentation-3d/relief/relief-geometry";
import { RELIEF_CATEGORY, type ReliefSource } from "@/features/presentation-3d/relief/relief-source";

// Shape is read from a smaller copy of the cutout (the grid has 150 rows); the texture keeps more.
const SHAPE_EDGE = 640;
const TEXTURE_EDGE = 1024;
// Cutout fringe dropped before bleeding (about 8 px on the demo's 1254 px cutouts).
const TEXTURE_INSET = 6;
const TEXTURE_BLEED = 24;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // Member images are signed Storage URLs on another origin; pixels are read below.
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("A garment image could not be loaded"));
    image.src = url;
  });
}

function pixels(image: HTMLImageElement, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("No 2D canvas");
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
}

function channel(data: ImageData, offset: number): Plane {
  const plane = new Uint8Array(data.width * data.height);
  for (let i = 0; i < plane.length; i += 1) plane[i] = data.data[i * 4 + offset];
  return { width: data.width, height: data.height, data: plane };
}

function texture(image: HTMLImageElement) {
  const data = pixels(image, TEXTURE_EDGE);
  const bled = bleedCutout(data.data, data.width, data.height, TEXTURE_INSET, TEXTURE_BLEED);
  const canvas = document.createElement("canvas");
  canvas.width = data.width;
  canvas.height = data.height;
  canvas.getContext("2d")?.putImageData(new ImageData(bled, data.width, data.height), 0, 0);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

async function optionalImage(url: string | undefined) {
  if (!url) return undefined;
  return loadImage(url).catch(() => undefined);
}

async function buildRelief(source: ReliefSource): Promise<Group> {
  const [front, back, frontDepth, backDepth] = await Promise.all([
    loadImage(source.front),
    optionalImage(source.back),
    optionalImage(source.frontDepth),
    optionalImage(source.backDepth),
  ]);
  const shape = source.shape ?? RELIEF_CATEGORY[source.category].shape;
  const height = source.height ?? RELIEF_CATEGORY[source.category].height;
  const mesh = buildReliefMesh(
    {
      alpha: channel(pixels(front, SHAPE_EDGE), 3),
      depth: frontDepth ? channel(pixels(frontDepth, SHAPE_EDGE), 0) : undefined,
    },
    back
      ? {
          alpha: channel(pixels(back, SHAPE_EDGE), 3),
          depth: backDepth ? channel(pixels(backDepth, SHAPE_EDGE), 0) : undefined,
        }
      : null,
    shape,
  );

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(mesh.positions, 3));
  geometry.setAttribute("uv", new BufferAttribute(mesh.uvs, 2));
  geometry.setIndex(new BufferAttribute(mesh.indices, 1));
  geometry.addGroup(0, mesh.frontCount, 0);
  geometry.addGroup(mesh.frontCount, mesh.indices.length - mesh.frontCount, 1);
  geometry.computeVertexNormals();

  const frontMap = texture(front);
  const backMap = back ? texture(back) : frontMap;
  const materials = [frontMap, backMap].map((map) => new MeshStandardMaterial({ map, metalness: 0, roughness: 1 }));
  const object = new Mesh(geometry, materials);
  object.scale.setScalar(height);
  const group = new Group();
  group.add(object);
  return group;
}

// One build per garment and image set, shared by every view that shows it.
const built = new Map<string, Promise<Group>>();

export function loadRelief(source: ReliefSource): Promise<Group> {
  const key = [source.key, source.height, source.front, source.back, source.frontDepth, source.backDepth, JSON.stringify(source.shape ?? null)].join("|");
  let relief = built.get(key);
  if (!relief) {
    relief = buildRelief(source);
    built.set(key, relief);
    relief.catch(() => built.delete(key));
  }
  return relief;
}
