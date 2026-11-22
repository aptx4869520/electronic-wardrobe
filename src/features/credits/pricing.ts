// Points and what they cost (ADR 0080, 0082). One point is one FASHN credit (about NT$2.4), so a price
// moves with what the picture costs to make. Prices are NT$, tax included.

export type PackProduct = "pack50" | "pack150" | "pack400";
export type PlanProduct = "monthly" | "yearly";
export type Product = PackProduct | PlanProduct;

export interface PackOffer {
  readonly kind: "pack";
  readonly product: PackProduct;
  readonly points: number;
  readonly priceNtd: number;
  readonly name: string;
}

export interface PlanOffer {
  readonly kind: "plan";
  readonly product: PlanProduct;
  readonly priceNtd: number;
  readonly name: string;
  // One payment for a month or a year of plan points, not renewed (ADR 0084: prepaid, so no
  // 定期定額 contract is needed). Buying again adds the period after the one paid for.
  readonly period: "month" | "year";
}

export const PACKS: readonly PackOffer[] = [
  { kind: "pack", product: "pack50", points: 50, priceNtd: 350, name: "50 points" },
  { kind: "pack", product: "pack150", points: 150, priceNtd: 900, name: "150 points" },
  { kind: "pack", product: "pack400", points: 400, priceNtd: 2200, name: "400 points" },
];

export const PLANS: readonly PlanOffer[] = [
  { kind: "plan", product: "monthly", priceNtd: 199, name: "Monthly plan", period: "month" },
  { kind: "plan", product: "yearly", priceNtd: 1990, name: "Yearly plan", period: "year" },
];

export const OFFERS: Readonly<Record<Product, PackOffer | PlanOffer>> = Object.fromEntries(
  [...PACKS, ...PLANS].map((offer) => [offer.product, offer]),
) as Record<Product, PackOffer | PlanOffer>;

export const isProduct = (value: unknown): value is Product => typeof value === "string" && value in OFFERS;

// The free allowance and a plan's monthly points. Plan points ("plan" pool) are topped up once a
// calendar month (Asia/Taipei) up to a cap, so unused ones carry over only so far.
export const FREE_POINTS = {
  // Once, the first time a member's points are read.
  signup: 60,
  // Each month without a plan: topped up to this many plan points.
  monthlyTopUp: 10,
} as const;

export const PLAN_POINTS = {
  // Each month while a plan lasts (the yearly plan too): up to this many new plan points...
  monthly: 32,
  // ...so that plan points do not go over this.
  cap: 64,
} as const;

// What each paid step costs. Laid-on previews and a look already made cost nothing.
export const POINT_COST = {
  // A clothing piece, shoes, a bag or an accessory put on by Try-On Max.
  piece: 2,
  // The back view, turned around by Edit.
  turn: 2,
  // The finished picture's backdrop cut away.
  cutout: 1,
  // A garment photo uploaded with Packshot (2) and its background removed (1).
  upload: 3,
  // A photo try-on, each FASHN step.
  photoStep: 2,
  // Touch up, paid when it starts, whether or not the result is kept (ADR 0082 addendum): redrawing a
  // packshot costs FASHN 3 credits (Packshot 2, Background Remove 1); 2 points still earn at least about
  // NT$10 against NT$7 at the cheapest point price. A hanger or clip repair (nano-banana and two
  // Replicate models, about US$0.045) costs 1.
  touchUpPackshot: 2,
  touchUpRepair: 1,
  // A pixel character after the free first one (ADR 0092): nano-banana, US$0.039.
  character: 1,
  // One more place to keep saved characters beyond the free seven, for good (ADR 0098, owner 2026-11-22).
  characterSlot: 1,
} as const;

// The month a grant belongs to, in Taiwan's time: "2026-11".
export function monthKey(at: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit" })
    .formatToParts(at);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return `${year}-${month}`;
}
