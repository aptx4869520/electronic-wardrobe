// Where things sit in the film's frame (ADR 0034). The opening clip (Kling, 1928 × 1072) and the
// still it ends on (nano-banana-pro, 2752 × 1536) match, so the still is placed exactly where the
// clip's last frame is: cover-fitted into the clip, and the clip cover-fitted into the frame.
const FRAME = { width: 1920, height: 1080 } as const;
const CLIP = { width: 1928, height: 1072 } as const;
const STILL = { width: 2752, height: 1536 } as const;

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const cover = (inner: { width: number; height: number }, outer: Box): Box => {
  const scale = Math.max(outer.width / inner.width, outer.height / inner.height);
  const width = inner.width * scale;
  const height = inner.height * scale;
  return { left: outer.left + (outer.width - width) / 2, top: outer.top + (outer.height - height) / 2, width, height };
};

export const clipBox = cover(CLIP, { left: 0, top: 0, ...FRAME });
export const sceneBox = cover(STILL, clipBox);

const stillToFrame = (x: number, y: number): Point => ({
  x: sceneBox.left + (x * sceneBox.width) / STILL.width,
  y: sceneBox.top + (y * sceneBox.height) / STILL.height,
});

// The screen's glass in the still, measured on a green version of it. TL, TR, BR, BL.
export const screenQuad: readonly Point[] = [
  stillToFrame(977, 647),
  stillToFrame(1805, 645),
  stillToFrame(1811, 1116),
  stillToFrame(970, 1116),
];

const xs = screenQuad.map((p) => p.x);
const ys = screenQuad.map((p) => p.y);

// The screen squared up: what the quad becomes as the camera arrives in front of it.
export const screenRect: Box = {
  left: Math.min(...xs),
  top: Math.min(...ys),
  width: Math.max(...xs) - Math.min(...xs),
  height: Math.max(...ys) - Math.min(...ys),
};

export const screenCentre: Point = {
  x: screenRect.left + screenRect.width / 2,
  y: screenRect.top + screenRect.height / 2,
};

// The white room is a cut-out of the display and table on their own (976 × 866, taken from a
// 2752 × 1536 picture at 888, 508), placed so its screen lies over the still's screen.
const WHITE = { width: 976, height: 866, screenLeft: 1062 - 888, screenTop: 528 - 508, screenWidth: 629 } as const;
const whiteScale = screenRect.width / WHITE.screenWidth;
export const whiteBox: Box = {
  left: screenRect.left - WHITE.screenLeft * whiteScale,
  top: screenRect.top - WHITE.screenTop * whiteScale,
  width: WHITE.width * whiteScale,
  height: WHITE.height * whiteScale,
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
