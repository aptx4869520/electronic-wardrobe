// Points and what they cost (ADR 0080, 0082, 0103): each feature is priced against provider cost
// and margin; website points are not a one-to-one API-credit conversion. Prices are NT$, tax included.

export type PackProduct = "pack50" | "pack150" | "pack400";
// The passes (ADR 0099): Standard keeps the old plan products' names, so "monthly" is Standard for a month.
export type PlanProduct = "monthly" | "yearly" | "plus_monthly" | "plus_yearly" | "pro_monthly" | "pro_yearly";
export type PassTier = "standard" | "plus" | "pro";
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
  readonly tier: PassTier;
}

// The three passes (ADR 0099): each month of one fills plan points up to `points`, its allowance, so
// unused points do not pile up. A year costs ten months. Every pass costs less per point than the
// cheapest pack (NT$5.50) and keeps about 40% margin with every point used (1 point ≈ NT$2.47 of FASHN).
export const PASSES: Readonly<Record<PassTier, { readonly name: string; readonly points: number; readonly month: number; readonly year: number }>> = {
  standard: { name: "Standard", points: 42, month: 199, year: 1990 },
  plus: { name: "Plus", points: 86, month: 399, year: 3990 },
  pro: { name: "Pro", points: 180, month: 799, year: 7990 },
};

export const PASS_TIERS: readonly PassTier[] = ["standard", "plus", "pro"];

const PLAN_PRODUCT: Readonly<Record<PassTier, Readonly<Record<"month" | "year", PlanProduct>>>> = {
  standard: { month: "monthly", year: "yearly" },
  plus: { month: "plus_monthly", year: "plus_yearly" },
  pro: { month: "pro_monthly", year: "pro_yearly" },
};

export const planProduct = (tier: PassTier, period: "month" | "year"): PlanProduct => PLAN_PRODUCT[tier][period];

export const PACKS: readonly PackOffer[] = [
  { kind: "pack", product: "pack50", points: 50, priceNtd: 350, name: "50 points" },
  { kind: "pack", product: "pack150", points: 150, priceNtd: 900, name: "150 points" },
  { kind: "pack", product: "pack400", points: 400, priceNtd: 2200, name: "400 points" },
];

export const PLANS: readonly PlanOffer[] = PASS_TIERS.flatMap((tier) => (["month", "year"] as const).map((period) => ({
  kind: "plan" as const,
  product: planProduct(tier, period),
  priceNtd: PASSES[tier][period],
  name: `${PASSES[tier].name} pass · ${period === "year" ? "a year" : "a month"}`,
  period,
  tier,
})));

// A plan product's pass, for a subscription row's `plan`.
export function passOf(product: PlanProduct): PassTier {
  return PASS_TIERS.find((tier) => PLAN_PRODUCT[tier].month === product || PLAN_PRODUCT[tier].year === product) ?? "standard";
}

export const OFFERS: Readonly<Record<Product, PackOffer | PlanOffer>> = Object.fromEntries(
  [...PACKS, ...PLANS].map((offer) => [offer.product, offer]),
) as Record<Product, PackOffer | PlanOffer>;

export const isProduct = (value: unknown): value is Product => typeof value === "string" && value in OFFERS;

// The free allowance. Plan points ("plan" pool) are topped up once a calendar month (Asia/Taipei) for
// members without a pass; a pass fills them to its allowance instead (ADR 0099).
export const FREE_POINTS = {
  // Once, the first time a member's points are read (60 until ADR 0099; uploads are free now).
  signup: 30,
  // Each month without a plan: topped up to this many plan points.
  monthlyTopUp: 10,
} as const;

// What each paid step costs. Laid-on previews and a look already made cost nothing.
export const POINT_COST = {
  // A clothing piece, shoes, a bag or an accessory put on by Try-On Max.
  piece: 2,
  // The back view, turned around by Edit.
  turn: 2,
  // The finished picture's backdrop cut away.
  cutout: 1,
  // A garment photo: cut out, cleaned and given depth for free (ADR 0099), within the daily limit. Its
  // packshot is a touch-up (touchUpPackshot).
  upload: 0,
  // A photo try-on, each FASHN step.
  photoStep: 2,
  // Touch up, paid when it starts, whether or not the result is kept (ADR 0082 addendum): redrawing a
  // packshot costs FASHN 3 credits (Packshot 2, Background Remove 1); 2 points still earn at least about
  // NT$10 against NT$7 at the cheapest point price. A hanger or clip repair (nano-banana and two
  // Replicate models, about US$0.045) costs 1.
  // 3 since ADR 0099, the packshot's FASHN cost, now that uploads no longer make one.
  touchUpPackshot: 3,
  touchUpRepair: 1,
  // A pixel character after the free first one (ADR 0092): nano-banana, US$0.039.
  character: 1,
  // One more place to keep saved characters beyond the free seven, for good (ADR 0098, owner 2026-11-22).
  characterSlot: 1,
  // The AI weather pick past the day's free ones (ADR 0103): Claude Haiku 5.5, about NT$0.04 a pick.
  aiPick: 1,
  // A photo try-on step at 2k for Pro (ADR 0103): FASHN charges one credit more a step; three points more
  // (owner, 2026-11-23: Pro-only features at a higher margin, 4 → 5 points a piece).
  hdStep: 3,
  // A new photo try-on's first step (owner, 2026-11-23): FASHN product-to-model with the face reference
  // costs 2 + 3 credits, so 5 points; at 2k 3 + 3 credits, so 8. Each piece after it is a photoStep.
  photoPortrait: 5,
  // At 2k 10 (8 until the owner raised Pro-only prices, 2026-11-23).
  hdPortrait: 10,
  // "Change the scene" (ADR 0103): Replicate google/nano-banana-pro at 2K, US$0.134 an image
  // by Google's price list (about NT$4.4), Pro only, 6 points.
  scene: 6,
} as const;

// The month a grant belongs to, in Taiwan's time: "2026-11".
export function monthKey(at: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit" })
    .formatToParts(at);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return `${year}-${month}`;
}

// What each member may keep (ADR 0102): pieces in the closet (samples not counted), packing lists and
// wishes. Null is no limit. A member over a limit keeps everything and only cannot add more.
export type MemberTier = "free" | PassTier;
// Bodies: named sets of sizes kept on Model (ADR 0103), Pro five, others one.
export type RoomKind = "pieces" | "packingLists" | "wishes" | "bodies";

export const TIER_LIMITS: Readonly<Record<MemberTier, Readonly<Record<RoomKind, number | null>>>> = {
  free: { pieces: 100, packingLists: 3, wishes: 20, bodies: 1 },
  standard: { pieces: 300, packingLists: 10, wishes: 100, bodies: 1 },
  plus: { pieces: null, packingLists: null, wishes: null, bodies: 1 },
  pro: { pieces: null, packingLists: null, wishes: null, bodies: 5 },
};

// The limit of one kind for a tier; null when there is none.
export const limitOf = (tier: MemberTier, kind: RoomKind): number | null => TIER_LIMITS[tier][kind];

// Whether one more would go over the tier's limit, with `count` already kept.
export const isFull = (tier: MemberTier, kind: RoomKind, count: number): boolean => {
  const limit = limitOf(tier, kind);
  return limit !== null && count >= limit;
};

// The first-month offer (ADR 0102, owner 2026-11-23): the Standard pass for a month costs NT$99 the
// first time a workspace buys any pass, with its full allowance. Yearly passes, Plus and Pro keep
// their prices. Worst case, every point used, is a loss of about NT$7 a member.
export const FIRST_MONTH = { product: "monthly", priceNtd: 99 } as const satisfies { readonly product: PlanProduct; readonly priceNtd: number };

// What an offer costs this member: the first-month price when it applies, else its own price.
export const priceFor = (product: Product, firstPass: boolean): number =>
  firstPass && product === FIRST_MONTH.product ? FIRST_MONTH.priceNtd : OFFERS[product].priceNtd;

// The AI weather pick's free picks a day (ADR 0103): Plus one, Pro three; points after.
export const AI_PICKS_FREE_A_DAY: Readonly<Record<MemberTier, number>> = { free: 0, standard: 0, plus: 1, pro: 3 };

// VIP (ADR 0110): an administrator gives it until a date. Packs come at the cost of a point plus a fee
// instead of the list's points, and Pro's features are open; passes keep their prices and points.
export const VIP = { feePercent: 10, monthlyCapNtd: 3000, maxFeePercent: 50, maxCapNtd: 20_000, maxDays: 365, maxNote: 80 } as const;

// What one point can cost at most: one FASHN credit, US$0.075 at 33 (checked 2026-12-10). No step may
// cost more credits than its points, or VIP packs would sell below cost (pricing.test.ts).
const POINT_COST_NTD = 2.475;

// The points a VIP gets for a pack's price: what is left after 5% business tax and ECPay's fee (2.75%, at
// least NT$5, and NT$1 an order; ADR 0080), at cost plus the fee. Rounded down, so never below cost.
export function vipPackPoints(priceNtd: number, feePercent: number): number {
  const net = priceNtd / 1.05 - Math.max(5, priceNtd * 0.0275) - 1;
  return Math.max(0, Math.floor(net / POINT_COST_NTD / (1 + feePercent / 100)));
}

// For a new member who came in with a referral code (ADR 0110): at once, and with their first payment at
// the usual price (not the first-month offer or a VIP pack, which leave nothing to give from).
export const REFERRAL_POINTS = { signup: 10, firstPurchase: 20 } as const;
