// A piece's flat sizes in cm, as shops list them (ADR 0052). Two are required, a width for across and
// a length for down; the rest correct what a hung photo reads worst.

export interface TopMeasurements {
  readonly shoulder: number; // 肩幅
  readonly length: number; // 着丈, from the back neck
  readonly sleeve?: number; // 袖丈, from the shoulder seam: finds a dropped shoulder's seam
  readonly chest?: number; // 身幅
}

export interface TrouserMeasurements {
  readonly waist: number; // ウエスト, the girth as listed (twice the flat width)
  readonly total?: number; // 総丈; without it, rise + inseam
  readonly rise?: number; // 股上: places the crotch when the hung legs lie together
  readonly inseam?: number; // 股下
  readonly hem?: number; // 裾幅, flat: hung legs overlap and read narrower
  readonly thigh?: number; // ワタリ
}

export interface SkirtMeasurements {
  readonly waist: number; // ウエスト, the girth as listed (twice the flat width)
  readonly total: number; // 総丈, waistband to hem
  readonly hem?: number; // 裾幅, flat: hung by the band, the folds read narrower
}

// Waistband to hem: 総丈, or 股上 + 股下.
export function trouserLength(m: TrouserMeasurements): number {
  if (m.total) return m.total;
  if (m.rise && m.inseam) return m.rise + m.inseam;
  throw new Error("Trousers need 総丈, or 股上 and 股下");
}
