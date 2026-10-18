// Where the monitor's screen sits in the two generated scenes (ADR 0034). Both scenes are
// 1344 × 768 and put the screen at the same place; corners are measured on the green screen
// and scaled to the 1920 × 1080 frame the scenes cover.
const SCENE = { width: 1344, height: 768 } as const;
const FRAME = { width: 1920, height: 1080 } as const;

// The scenes are a little taller than 16:9, so they are scaled to the frame's width and centred.
const sceneScale = FRAME.width / SCENE.width;
const sceneTop = (FRAME.height - SCENE.height * sceneScale) / 2;

export interface Point {
  readonly x: number;
  readonly y: number;
}

const toFrame = (x: number, y: number): Point => ({ x: x * sceneScale, y: sceneTop + y * sceneScale });

// Top-left, top-right, bottom-right, bottom-left.
export const screenQuad: readonly Point[] = [
  toFrame(606.5, 339),
  toFrame(759, 335),
  toFrame(750, 443.5),
  toFrame(597, 440),
];

export const sceneBox = {
  top: sceneTop,
  height: SCENE.height * sceneScale,
} as const;

const xs = screenQuad.map((p) => p.x);
const ys = screenQuad.map((p) => p.y);

// The screen squared up: what the quad becomes as the camera arrives in front of it.
export const screenRect = {
  left: Math.min(...xs),
  top: Math.min(...ys),
  width: Math.max(...xs) - Math.min(...xs),
  height: Math.max(...ys) - Math.min(...ys),
} as const;

export const screenCentre: Point = {
  x: screenRect.left + screenRect.width / 2,
  y: screenRect.top + screenRect.height / 2,
};

// What the screen shows is drawn at full frame width and the screen's own proportions, so when
// the camera fills the frame with the screen it is shown at 1:1 and stays sharp.
export const canvas = {
  width: FRAME.width,
  height: Math.round((FRAME.width * screenRect.height) / screenRect.width),
} as const;

// CSS matrix3d that maps a width × height box (origin top-left) onto a quad (TL, TR, BR, BL).
export function quadTransform(width: number, height: number, quad: readonly Point[]): string {
  const [p0, p1, p2, p3] = quad;
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const dy3 = p0.y - p1.y + p2.y - p3.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;
  const m = [a / width, d / width, 0, g / width, b / height, e / height, 0, h / height, 0, 0, 1, 0, p0.x, p0.y, 0, 1];
  return `matrix3d(${m.join(",")})`;
}
