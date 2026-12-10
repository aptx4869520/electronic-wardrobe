import type { RATIOS } from "./options";

export interface Crop { readonly ratio: typeof RATIOS[number]; readonly x: number; readonly y: number }

// The largest box of this ratio inside the picture, as shares of it: the same sums as the cut itself
// (service.ts). It has room to move one way at most.
export function cropBox(picture: { readonly width: number; readonly height: number }, crop: Crop) {
  const [a, b] = crop.ratio.split(":").map(Number);
  const own = picture.width / picture.height, asked = a / b;
  const width = Math.min(1, asked / own), height = Math.min(1, own / asked);
  return { width, height, left: (1 - width) * crop.x / 100, top: (1 - height) * crop.y / 100, axis: width < 0.999 ? "x" as const : height < 0.999 ? "y" as const : null };
}

// Where the box is after a drag, moved by these shares of the picture. 0 to 100 along its free way.
export function dragCrop(picture: { readonly width: number; readonly height: number }, from: Crop, dx: number, dy: number): Crop {
  const box = cropBox(picture, from);
  if (!box.axis) return from;
  const moved = box.axis === "x" ? from.x + dx / (1 - box.width) * 100 : from.y + dy / (1 - box.height) * 100;
  return { ...from, [box.axis]: Math.min(100, Math.max(0, moved)) };
}
