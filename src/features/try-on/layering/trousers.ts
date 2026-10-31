import { MANNEQUIN, frontWidthCm, mannequinMasks, type MannequinProfile } from "@/features/try-on/layering/mannequin";
import { trouserLength, type TrouserMeasurements } from "@/features/try-on/layering/measurements";
import { extents, innerGap, roundHalfEven, rowRange, rowWidths, span, type Mask } from "@/features/try-on/layering/raster";
import { stackWarped, warpMesh, type Point, type Triangle, type Warped } from "@/features/try-on/layering/warp";

// Hung trousers laid on the mannequin (ADR 0052): a port of real_experiment.py's place_trousers. One
// mesh for the seat (waistband to crotch) in three columns, then each leg in two (outer, inner), each
// warped from its own half of the photo so nothing fills in between the legs. Across, the waist sets
// the scale; down, 総丈 (or 股上 + 股下).

// Of the rise, the part seen from the front: upright, it curves under between the legs.
const RISE_SHOWS = 0.85;
// cm a pair's crotch hangs below the body's (assumed; a tailored pair's is less).
const CROTCH_DROP = 3;

// The waistband's top, the crotch, the hems' lowest row and the fly. The fly is the middle of the
// first row nearly as wide as the waistband: a pair hung tilted shows only one corner of the band at
// its top, and the middle of that sat by the outer edge.
function landmarks(mask: Mask, widths: Int32Array): { top: number; crotch: number; bottom: number; mid: number } {
  const [top, bottom] = rowRange(mask);
  const waistRow = firstNearlyWidest(widths, top, bottom) + 2;
  const [lo, hi] = extents(mask, waistRow)!;
  const mid = Math.floor((lo + hi) / 2);
  for (let y = waistRow + Math.floor((bottom - waistRow) / 5); y < bottom - 12; y += 1) {
    const gaps = [0, 6, 12].map((k) => innerGap(mask, y + k, mid));
    if (gaps.every((g) => g)) return { top, crotch: y, bottom, mid: gaps[0]! };
  }
  return { top, crotch: top + Math.trunc((bottom - top) * 0.36), bottom, mid };
}

// Within the top 15% of the piece, the first row at least 80% as wide as the widest there.
function firstNearlyWidest(widths: Int32Array, top: number, bottom: number): number {
  const end = top + Math.trunc(0.15 * (bottom - top));
  let widest = 0;
  for (let y = top; y < end; y += 1) widest = Math.max(widest, widths[y]);
  for (let y = top; y < end; y += 1) if (widths[y] >= 0.8 * widest) return y;
  return top;
}

export async function placeTrousers(mask: Mask, m: TrouserMeasurements, profile: MannequinProfile = MANNEQUIN): Promise<Warped> {
  const px = (cm: number) => cm * profile.pxPerCm;
  const midX = profile.midX;
  const { width: W, height: H } = mask;
  const widths = rowWidths(mask);
  const marks = landmarks(mask, widths);
  let { crotch, mid } = marks;
  const bottom = marks.bottom;
  // A hung pair often tilts, one corner of the waistband higher: the waist is the first row nearly
  // as wide as the band's widest.
  let top = firstNearlyWidest(widths, marks.top, bottom);
  // The hanger's clips bite notches into the band's top: start at the first row without a gap.
  for (let i = 0; i < 20; i += 1) {
    const [lo, hi] = extents(mask, top + 2)!;
    let whole = true;
    for (let x = lo; x <= hi; x += 1) if (!mask.data[(top + 2) * W + x]) whole = false;
    if (whole) break;
    top += 1;
  }
  const waist = extents(mask, top + 2)!;
  const legsTouch = crotch > top + 0.55 * (bottom - top);
  if (legsTouch) {
    // Hung legs lie against each other and part only near the hems: no crotch to see, so place it by
    // the rise's share of the length (or a usual 36%) and split at the waistband's middle (the fly).
    const share = m.rise && m.inseam ? m.rise / (m.rise + m.inseam) : m.rise ? m.rise / trouserLength(m) : 0.36;
    crotch = top + Math.trunc(share * (bottom - top));
    mid = Math.trunc((waist[0] + waist[1]) / 2);
  }
  // Where the legs do part in the photo, follow the gap down (it wanders as one leg lies across the
  // other). Above where they part, the legs still meet along a line: run it straight from the fly.
  const split = new Int32Array(H).fill(mid);
  let gap = mid;
  let opened: number | null = null;
  for (let sy = crotch; sy <= bottom; sy += 1) {
    const found = innerGap(mask, sy, gap, 30);
    if (found && opened === null) opened = sy;
    gap = found || gap;
    split[sy] = gap;
  }
  if (opened) {
    // As numpy's linspace, so the rounding agrees with the experiment's.
    const n = opened - crotch;
    const step = (split[opened] - mid) / (n - 1);
    for (let k = 0; k < n; k += 1) split[crotch + k] = roundHalfEven(n === 1 ? mid : k === n - 1 ? split[opened] : k * step + mid);
  }
  // Each leg's own half of the photo, and its hem. A pair hung by one corner has one leg longer in
  // the photo, and its hem slants: where the slant begins (the leg suddenly narrower than a little
  // above) the mesh stops following the outline and keeps that row's edges down to the tip.
  const sides = new Map<-1 | 1, Mask>();
  const hems = new Map<-1 | 1, [number, number]>();
  for (const sign of [-1, 1] as const) {
    const data = new Uint8Array(W * H);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const left = x < split[y];
        if (mask.data[y * W + x] && (sign < 0 ? left : !left)) data[y * W + x] = 1;
      }
    }
    const side: Mask = { width: W, height: H, data };
    sides.set(sign, side);
    const legWidths = rowWidths(side).slice(crotch);
    let last = legWidths.length - 1;
    while (last > 0 && legWidths[last] === 0) last -= 1;
    const look = Math.max(Math.trunc(0.08 * last), 1);
    let slant = last;
    for (let k = look; k <= last; k += 1) {
      if (legWidths[k] < 0.8 * legWidths[k - look]) {
        slant = k;
        break;
      }
    }
    hems.set(sign, [crotch + slant, crotch + last - 3]);
  }
  const hem = Math.max(hems.get(-1)![1], hems.get(1)![1]);
  // On a body the cloth wraps round, so from the front widths shrink: the torso's ellipse at the seat,
  // easing to a leg's rounder one by the knee.
  const scale = px(m.waist / 2) / (waist[1] - waist[0]);
  const scaleY = px(trouserLength(m)) / (hem - top);
  const seatWrap = frontWidthCm(m.waist, profile.torsoRatio) / (m.waist / 2);
  const legWrap = frontWidthCm(60, profile.legRatio) / 30; // the ratio depends only on the shape
  const crotchT = profile.crotchY + px(CROTCH_DROP);
  // A long pair stops above the bare feet.
  const legScale = Math.min(scaleY, (profile.hemLimitY - crotchT) / (hem - crotch));
  const legLen = hem - crotch;
  const wrap = (sy: number) => seatWrap + (legWrap - seatWrap) * Math.min(Math.max((sy - crotch) / (0.4 * legLen), 0), 1);
  const place = (x: number, sy: number): [number, number] => [
    midX + (x - mid) * scale * wrap(sy),
    crotchT + (sy - crotch) * (sy < crotch ? scaleY * RISE_SHOWS : legScale),
  ];

  const { body, arms } = await mannequinMasks(profile);
  // Trousers cover the legs and hips, never the hands.
  const need: Mask = { ...body, data: body.data.map((v, i) => (v && !arms.data[i] ? 1 : 0)) };
  // The seat: waistband, two rows of hip, the crotch.
  const seatRows = [top + 2, Math.trunc(top + (1 / 3) * (crotch - top)), Math.trunc(top + (2 / 3) * (crotch - top)), crotch];
  const seatSrc: Point[] = [];
  const seatDst: [number, number][] = [];
  for (const sy of seatRows) {
    const [lo, hi] = extents(mask, sy)!;
    seatSrc.push([lo, sy], [mid, sy], [hi, sy]);
    seatDst.push(place(lo, sy), place(mid, sy), place(hi, sy));
  }
  seatRows.forEach((_, k) => {
    const reach = extents(need, seatDst[3 * k][1]);
    if (reach) {
      seatDst[3 * k][0] = Math.min(seatDst[3 * k][0], reach[0] - 4);
      seatDst[3 * k + 2][0] = Math.max(seatDst[3 * k + 2][0], reach[1] + 4);
    }
  });
  const seatTris: Triangle[] = [];
  for (let k = 0; k < seatRows.length - 1; k += 1) {
    const a = 3 * k;
    const b = 3 * k + 3;
    for (const j of [0, 1]) seatTris.push([a + j, a + j + 1, b + j], [a + j + 1, b + j + 1, b + j]);
  }
  const seatMask: Mask = {
    width: W,
    height: H,
    data: mask.data.map((v, i) => {
      const y = Math.floor(i / W);
      return v && y >= top + 2 && y <= crotch ? 1 : 0;
    }),
  };
  const parts = [warpMesh(seatMask, seatSrc, seatDst, seatTris)];
  // The legs: the crotch row (shared with the seat) and every twentieth of the way to the hem.
  for (const sign of [-1, 1] as const) {
    const [slant, tip] = hems.get(sign)!;
    const legSpan = (y: number) => (sign < 0 ? span(mask, y, 0, split[y]) : span(mask, y, split[y], W))!;
    // The hem width, when known: hung legs overlap, so each shows narrower than it is. Widen from
    // nothing at the crotch to the measured at the hem.
    const [hemLo, hemHi] = legSpan(slant);
    const flare = m.hem ? px(m.hem) / ((hemHi - hemLo) * scale) : 1;
    const legRows = [crotch];
    for (let i = 0; i < 20; i += 1) legRows.push(Math.trunc(crotch + (0.05 + i * 0.05) * (tip - crotch)));
    const src: Point[] = [];
    const dst: Point[] = [];
    for (const sy of legRows) {
      const [lo, hi] = legSpan(Math.min(sy, slant));
      let [outer, inner] = sign < 0 ? [lo, hi] : [hi, lo];
      if (sy === crotch) inner = mid; // shared with the seat's middle point
      let tOuter = place(outer, sy);
      const tInner = place(inner, sy);
      if (sy === crotch) {
        // The seam with the seat: its outer point too, or the two meshes tear apart there.
        const shared = sign < 0 ? seatSrc.length - 3 : seatSrc.length - 1;
        outer = seatSrc[shared][0];
        tOuter = [...seatDst[shared]];
      }
      if (legsTouch) {
        // Side by side on a body, the inner seams run straight down from the crotch, parting a little.
        tInner[0] = midX + (sign * px(1.5) * (sy - crotch)) / legLen;
      }
      const share = (Math.min(sy, slant) - crotch) / (slant - crotch);
      tOuter[0] = tInner[0] + (tOuter[0] - tInner[0]) * (1 + (flare - 1) * share);
      const ty = tOuter[1];
      const side = sign < 0 ? span(need, ty, 0, midX) : span(need, ty, midX, W);
      if (side && sy > crotch && ty < profile.legStopY) {
        if (sign < 0) {
          tOuter[0] = Math.min(tOuter[0], side[0] - 4);
          tInner[0] = Math.max(tInner[0], Math.min(side[1] + 3, midX - 1));
        } else {
          tOuter[0] = Math.max(tOuter[0], side[1] + 4);
          tInner[0] = Math.min(tInner[0], Math.max(side[0] - 3, midX + 1));
        }
      }
      src.push([outer, sy], [inner, sy]);
      dst.push(tOuter, tInner);
    }
    const tris: Triangle[] = [];
    for (let k = 0; k < legRows.length - 1; k += 1) {
      const a = 2 * k;
      const b = 2 * k + 2;
      tris.push([a, a + 1, b], [a + 1, b + 1, b]);
    }
    const side = sides.get(sign)!;
    const legMask: Mask = { ...side, data: side.data.map((v, i) => (v && i >= crotch * W ? 1 : 0)) };
    parts.push(warpMesh(legMask, src, dst, tris));
  }
  return stackWarped(parts);
}
