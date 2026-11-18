import { MANNEQUIN, frontWidthCm, mannequinMasks, type MannequinProfile } from "@/features/try-on/layering/mannequin";
import type { SkirtMeasurements } from "@/features/try-on/layering/measurements";
import { extents, rowRange, rowWidths, type Mask } from "@/features/try-on/layering/raster";
import { warpMesh, type Point, type Triangle, type Warped } from "@/features/try-on/layering/warp";

// A hung skirt laid on the mannequin (2026-11-18): one piece from the waistband to the hem, with no
// crotch or legs to split, so a single mesh of three columns (each side, the middle). Across, the waist
// sets the scale (the band wraps round the body, so from the front it shows narrower than laid flat);
// down, 総丈 from the mannequin's waist. The flat hem width, when given, sets how far it flares.

// Rows of the mesh between the waistband and the hem.
const ROWS = 12;
// The band sits at the mannequin's natural waist: its narrowest row between these shares of the way
// from the shoulders to the crotch.
const WAIST_SEARCH: readonly [number, number] = [0.45, 0.9];

// The waistband's top: the first row nearly as wide as the band's widest (a skirt hung by one clip
// tilts), then down past the notches the hanger's clips bite into it.
function bandTop(mask: Mask, widths: Int32Array, top: number, bottom: number): number {
  const end = top + Math.trunc(0.15 * (bottom - top));
  let widest = 0;
  for (let y = top; y < end; y += 1) widest = Math.max(widest, widths[y]);
  let band = top;
  for (let y = top; y < end; y += 1) {
    if (widths[y] >= 0.8 * widest) {
      band = y;
      break;
    }
  }
  for (let i = 0; i < 20; i += 1) {
    const row = extents(mask, band + 2);
    if (!row) break;
    let whole = true;
    for (let x = row[0]; x <= row[1]; x += 1) if (!mask.data[(band + 2) * mask.width + x]) whole = false;
    if (whole) break;
    band += 1;
  }
  return band;
}

// The mannequin's natural waist: the narrowest row of its body (without the arms) between the
// shoulders and the crotch.
export function waistRow(need: Mask, profile: MannequinProfile): number {
  const from = Math.trunc(profile.shoulderY + WAIST_SEARCH[0] * (profile.crotchY - profile.shoulderY));
  const to = Math.trunc(profile.shoulderY + WAIST_SEARCH[1] * (profile.crotchY - profile.shoulderY));
  let best = from;
  let narrowest = Number.POSITIVE_INFINITY;
  for (let y = from; y <= to; y += 1) {
    const row = extents(need, y);
    if (!row) continue;
    const width = row[1] - row[0];
    if (width < narrowest) {
      narrowest = width;
      best = y;
    }
  }
  return best;
}

export async function placeSkirt(mask: Mask, m: SkirtMeasurements, profile: MannequinProfile = MANNEQUIN): Promise<Warped> {
  const px = (cm: number) => cm * profile.pxPerCm;
  const midX = profile.midX;
  const widths = rowWidths(mask);
  const [first, last] = rowRange(mask);
  const top = bandTop(mask, widths, first, last);
  const bottom = last - 2;
  const band = extents(mask, top + 2);
  if (!band || bottom <= top + 10) throw new Error("The skirt's outline could not be read");

  const { body, arms } = await mannequinMasks(profile);
  // A skirt covers the hips and legs, never the hands.
  const need: Mask = { ...body, data: body.data.map((v, i) => (v && !arms.data[i] ? 1 : 0)) };
  const waistY = waistRow(need, profile);

  // Across: the band laid flat is half the waist; on the body it wraps round the torso's ellipse.
  const scale = px(m.waist / 2) / (band[1] - band[0]);
  const wrap = frontWidthCm(m.waist, profile.torsoRatio) / (m.waist / 2);
  // Down: 総丈 from the waist, stopping above the bare feet.
  const scaleY = Math.min(px(m.total) / (bottom - top), (profile.hemLimitY - waistY) / (bottom - top));
  // The hem's flare, when its flat width is known: hung by the band, a skirt's folds read narrower.
  const hemRow = extents(mask, bottom);
  const flare = m.hem && hemRow ? px(m.hem) / ((hemRow[1] - hemRow[0]) * scale) : 1;

  const rows: number[] = [];
  for (let k = 0; k <= ROWS; k += 1) rows.push(Math.trunc(top + 2 + (k / ROWS) * (bottom - top - 2)));
  const src: Point[] = [];
  const dst: Point[] = [];
  rows.forEach((sy, k) => {
    const [lo, hi] = extents(mask, sy) ?? band;
    const centre = (lo + hi) / 2;
    const ty = waistY + (sy - top) * scaleY;
    const spread = scale * wrap * (1 + (flare - 1) * (k / ROWS));
    let left = midX + (lo - centre) * spread;
    let right = midX + (hi - centre) * spread;
    // It hangs over the body: the hips and legs never show past its sides.
    const reach = ty < profile.legStopY ? extents(need, Math.round(ty)) : null;
    if (reach) {
      left = Math.min(left, reach[0] - 4);
      right = Math.max(right, reach[1] + 4);
    }
    src.push([lo, sy], [centre, sy], [hi, sy]);
    dst.push([left, ty], [(left + right) / 2, ty], [right, ty]);
  });
  const tris: Triangle[] = [];
  for (let k = 0; k < rows.length - 1; k += 1) {
    const a = 3 * k;
    const b = 3 * k + 3;
    for (const j of [0, 1]) tris.push([a + j, a + j + 1, b + j], [a + j + 1, b + j + 1, b + j]);
  }
  const piece: Mask = {
    ...mask,
    data: mask.data.map((v, i) => {
      const y = Math.floor(i / mask.width);
      return v && y >= top + 2 && y <= bottom ? 1 : 0;
    }),
  };
  return warpMesh(piece, src, dst, tris);
}
