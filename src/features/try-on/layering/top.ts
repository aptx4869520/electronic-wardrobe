import { MANNEQUIN, mannequinMasks, type MannequinProfile } from "@/features/try-on/layering/mannequin";
import type { TopMeasurements } from "@/features/try-on/layering/measurements";
import { extents, rowRange, rowWidths, type Mask } from "@/features/try-on/layering/raster";
import { warpMesh, type Point, type Triangle, type Warped } from "@/features/try-on/layering/warp";

// A hung top laid on the mannequin (ADR 0052): a port of real_experiment.py's place_top. A hung piece
// already hangs as the mannequin stands (arms down), so it is not taken apart: one mesh of rows
// (collar, shoulder, armpit, elbow, cuff, below the cuff, hem) carries the whole piece. Across, the
// shoulder width sets the scale; down, 着丈.

// How much narrower a loose top's body reads from the front than flat (assumed; a fitted one wraps more).
const TOP_WRAP = 0.85;

export interface PlacedTop {
  readonly layer: Warped;
  // The sleeves' end on the mannequin, or null for a vest or sleeves running to the hem: the hands
  // stay on top only below it.
  readonly cuffY: number | null;
}

// Going down each outer edge, the first place it turns nearly upright (under a quarter pixel
// sideways per row over the next 12 rows). A hanger rounds the shoulders: there is no sharp corner.
function shoulderPoints(mask: Mask, top: number, bottom: number): [Point, Point] {
  const found: Point[] = [];
  for (const side of [0, 1] as const) {
    let point: Point | null = null;
    for (let y = top + Math.trunc(0.03 * (bottom - top)); y < top + Math.trunc(0.4 * (bottom - top)); y += 1) {
      const here = extents(mask, y);
      const below = extents(mask, y + 12);
      if (here && below && Math.abs(below[side] - here[side]) / 12 < 0.25) {
        point = [here[side], y];
        break;
      }
    }
    if (!point) {
      const y = top + Math.trunc(0.15 * (bottom - top));
      point = [extents(mask, y)![side], y];
    }
    found.push(point);
  }
  return [found[0], found[1]];
}

// The sleeve's end: going down the outer edge, the first place it steps inwards by more than 10 px
// (the body carries on below a sleeve). Null when the sleeve runs to the hem.
function cuffRow(mask: Mask, start: number, bottom: number, sign: -1 | 1): number | null {
  for (let y = Math.trunc(start); y < bottom - 8; y += 1) {
    const here = extents(mask, y);
    const below = extents(mask, y + 6);
    if (!here || !below) continue;
    const step = sign < 0 ? below[0] - here[0] : here[1] - below[1];
    if (step > 10) return y;
  }
  return null;
}

function sleeveCm(seams: readonly Point[], corners: readonly Point[], across: number, down: number): number {
  const lengths = seams.map((p, i) => Math.hypot((corners[i][0] - p[0]) * across, (corners[i][1] - p[1]) * down));
  return (lengths[0] + lengths[1]) / 2;
}

// The shoulder seams, when the sleeve length is known as well. On a dropped shoulder the seam lies
// down the arm, past where the outline turns upright. Going down each outer edge the seams widen and
// the sleeves shorten: take the row where the sleeve, at the scale the seams' width gives across and
// `down` (cm per photo pixel) gives down, is as long as measured.
function shoulderSeams(mask: Mask, points: [Point, Point], cuff: number, shoulder: number, sleeve: number, down: number): [Point, Point] {
  const corners = ([0, 1] as const).map((side) => [extents(mask, cuff - 3)![side], cuff - 3] as Point);
  let best: number | null = null;
  let seams = points;
  const lowest = Math.max(points[0][1], points[1][1]);
  for (let d = -30; d < Math.trunc(0.6 * (cuff - lowest)); d += 1) {
    const here = points.map(([, y]) => extents(mask, y + d));
    if (!here[0] || !here[1]) continue;
    const pair: [Point, Point] = [
      [here[0][0], points[0][1] + d],
      [here[1][1], points[1][1] + d],
    ];
    const across = shoulder / (pair[1][0] - pair[0][0]);
    const miss = Math.abs(sleeveCm(pair, corners, across, down) - sleeve);
    if (best === null || miss < best) {
      best = miss;
      seams = pair;
    }
  }
  return seams;
}

// Where 着丈 starts: the first row at least 30% as wide as the shoulders. Above it are the hook and the
// hanger's neck, which a cut-out can keep.
function backNeck(widths: Int32Array, top: number, bottom: number, shoulderPx: number): number {
  for (let y = top; y < bottom; y += 1) if (widths[y] >= 0.3 * shoulderPx) return y;
  return top;
}

export async function placeTop(
  mask: Mask,
  m: TopMeasurements,
  vest: boolean,
  profile: MannequinProfile = MANNEQUIN,
  // The trousers already laid under it, if any.
  under: Mask | null = null,
): Promise<PlacedTop> {
  const { width: W, height: H } = mask;
  const px = (cm: number) => cm * profile.pxPerCm;
  const [top, bottom] = rowRange(mask);
  const first = extents(mask, top + 4)!;
  const centre = (first[0] + first[1]) / 2;
  const [[slx, sly], [srx, sry]] = shoulderPoints(mask, top, bottom);
  const shoulderY = (sly + sry) / 2;
  const cuffs = ([-1, 1] as const).map((s) => cuffRow(mask, shoulderY + 0.3 * (bottom - shoulderY), bottom, s));
  // Both sleeves are as long; a body that flares as wide as the sleeve hides one side's step.
  const found = cuffs.filter((c): c is number => !!c);
  const cuff = found.length && !vest ? Math.min(...found) : null;
  // The hem: the lowest row still at least 60% as wide as the piece (ties and tassels hang below).
  const widths = rowWidths(mask);
  let widest = 0;
  for (let y = top; y <= bottom; y += 1) widest = Math.max(widest, widths[y]);
  let hem = top;
  for (let y = top; y <= bottom; y += 1) if (widths[y] >= 0.6 * widest) hem = y;
  // Rows of the mesh, in the photo.
  const rows = [top + 2, shoulderY];
  if (cuff) rows.push(shoulderY + 0.25 * (cuff - shoulderY), shoulderY + 0.6 * (cuff - shoulderY), cuff - 3, cuff + 12);
  rows.push(top + 0.85 * (hem - top), hem);
  const ys = [...new Set(rows.map((y) => Math.trunc(y)))].sort((a, b) => a - b);
  const src: Point[] = [];
  const rowIndex: number[] = [];
  for (const y of ys) {
    let [lo, hi] = extents(mask, y)!;
    if (y === Math.trunc(shoulderY)) [lo, hi] = [slx, srx];
    rowIndex.push(src.length);
    src.push([lo, y], [centre, y], [hi, y]);
  }
  // Down, 着丈 sets the scale from the back neck to the hem; across, the shoulder width does. With the
  // sleeve length, the seams set it; the mesh still hangs from the turning point, which is where the
  // piece sits on the mannequin's shoulders.
  const neck = backNeck(widths, top, bottom, srx - slx);
  const down = m.length / (hem - neck); // cm per photo pixel
  const seams: [Point, Point] =
    cuff && m.sleeve
      ? shoulderSeams(mask, [[slx, sly], [srx, sry]], cuff, m.shoulder, m.sleeve, down)
      : [[slx, sly], [srx, sry]];
  const scale = px(m.shoulder) / (seams[1][0] - seams[0][0]);
  const scaleY = px(down);
  const targetShoulderY = profile.shoulderY + 4;
  const armpit = shoulderY + 0.2 * ((cuff || bottom) - shoulderY);
  // On a body the cloth below the shoulders wraps round, so from the front it reads narrower, while
  // the shoulder line itself stays as wide.
  const wrap = (y: number) => 1 - (1 - TOP_WRAP) * Math.min(Math.max((y - shoulderY) / Math.max(armpit - shoulderY, 1), 0), 1);
  const dst: [number, number][] = src.map(([x, y]) => [profile.midX + (x - centre) * scale * wrap(y), targetShoulderY + (y - shoulderY) * scaleY]);
  // Cover the mannequin: down to the sleeve's end a row must cover body and arms, below it the body.
  const { body, arms } = await mannequinMasks(profile);
  const bodyOnly: Mask = { ...body, data: body.data.map((v, i) => (v && !arms.data[i] ? 1 : 0)) };
  const cuffY = cuff ? targetShoulderY + (cuff - shoulderY) * scaleY : null;
  ys.forEach((_, k) => {
    const i = rowIndex[k];
    const ty = dst[i][1];
    if (ty < targetShoulderY + 6 || ty >= H) return;
    const need = vest || (cuffY && ty > cuffY) ? bodyOnly : body;
    let reach = extents(need, ty);
    // Below the crotch it covers the trousers under it too: worn over a wide pair, a coat is pushed out
    // by it. Stopped at the pair's width instead, the legs stood out past the hem as a block with a
    // square corner (2026-10-31).
    const wide = under && ty >= profile.crotchY ? extents(under, ty) : null;
    if (wide) reach = reach ? [Math.min(reach[0], wide[0]), Math.max(reach[1], wide[1])] : wide;
    if (reach) {
      dst[i] = [Math.min(dst[i][0], reach[0] - 4), ty];
      dst[i + 2] = [Math.max(dst[i + 2][0], reach[1] + 4), ty];
    }
  });
  const tris: Triangle[] = [];
  for (let k = 0; k < ys.length - 1; k += 1) {
    const a = rowIndex[k];
    const b = rowIndex[k + 1];
    for (const j of [0, 1]) tris.push([a + j, a + j + 1, b + j], [a + j + 1, b + j + 1, b + j]);
  }
  const layer = warpMesh(mask, src, dst, tris);
  // A hanger props the back collar up and squares the shoulders. Nothing goes above the neck, nor
  // beside it above the profile's collar line, which follows the shoulders and carries on down the arm.
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) if (y < profile.collar[x]) layer.from[y * W + x] = -1;
  }
  return { layer, cuffY };
}
