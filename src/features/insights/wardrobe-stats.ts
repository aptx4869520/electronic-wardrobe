import { GARMENT_STYLES } from "@/features/garments/constants";
import type { Garment, GarmentCategory, GarmentStyle } from "@/features/garments/types";

// The wardrobe dashboard's numbers (ADR 0048), worked out from the pieces and the calendar's days.
// A piece is worn once for each day up to today whose look includes it; a later day is only a plan.

export interface WornDay {
  readonly day: string; // YYYY-MM-DD, the member's own date
  readonly garmentIds: readonly string[];
}

export type StatsGarment = Pick<
  Garment,
  "id" | "name" | "brand" | "category" | "color" | "purchasePrice" | "styles" | "imageUrl" | "createdAt"
> & Partial<Pick<Garment, "purchasedOn">>;

// The day a piece became the member's (ADR 0099): when it was bought if they wrote it down, otherwise
// when it was added. YYYY-MM-DD.
export const ownedSince = (garment: Pick<StatsGarment, "createdAt" | "purchasedOn">): string =>
  garment.purchasedOn ?? garment.createdAt.slice(0, 10);

export interface PieceWear {
  readonly garment: StatsGarment;
  readonly wears: number;
  readonly lastWorn: string | null;
}

export interface Share<Key extends string = string> {
  readonly key: Key;
  readonly count: number;
  readonly share: number; // 0..1 of the total the chart is drawn from
}

export interface WardrobeStats {
  readonly totalItems: number;
  readonly totalValue: number;
  readonly pricedItems: number;
  readonly wornThisMonth: number;
  readonly unusedSixMonths: number;
  readonly loggedDays: number;
  readonly mostWorn: readonly PieceWear[];
  readonly leastWorn: readonly PieceWear[];
  // Pieces with a price and at least one wear, cheapest per wear first.
  readonly costPerWear: readonly (PieceWear & { readonly perWear: number })[];
  readonly categories: readonly Share<GarmentCategory>[];
  readonly colors: readonly Share<ColorFamily>[];
  readonly brands: readonly Share[];
  readonly styles: readonly Share<GarmentStyle>[];
  readonly styledItems: number;
  // "Monochrome", then the leading styles, for one line under the numbers.
  readonly summary: readonly string[];
}

export const COLOR_FAMILIES = ["black", "white", "grey", "blue", "brown", "green", "red", "pink", "yellow", "purple", "other"] as const;
export type ColorFamily = (typeof COLOR_FAMILIES)[number];

// Colors are free text; the first word that names a family decides it ("Ink blue" is blue).
const FAMILY_WORDS: readonly [ColorFamily, RegExp][] = [
  ["black", /\b(black|jet|onyx|noir)\b/],
  ["white", /\b(white|ivory|cream|bone|ecru|off-white|snow)\b/],
  ["grey", /\b(grey|gray|graphite|charcoal|slate|silver|ash|stone)\b/],
  ["blue", /\b(blue|navy|ink|indigo|denim|cobalt|sky|teal)\b/],
  ["brown", /\b(brown|tan|camel|beige|khaki|sand|chocolate|cognac|taupe)\b/],
  ["green", /\b(green|olive|khaki green|sage|acid|lime|forest|mint)\b/],
  ["red", /\b(red|burgundy|wine|maroon|crimson|rust)\b/],
  ["pink", /\b(pink|rose|blush|fuchsia)\b/],
  ["yellow", /\b(yellow|mustard|gold|lemon|orange)\b/],
  ["purple", /\b(purple|violet|lilac|lavender|plum)\b/],
];

export function colorFamily(color: string | undefined): ColorFamily {
  const text = (color ?? "").toLowerCase();
  let best: { family: ColorFamily; at: number } | null = null;
  for (const [family, words] of FAMILY_WORDS) {
    const match = words.exec(text);
    // The last family word wins ("Ink blue" is blue, "Acid green" is green).
    if (match && (!best || match.index > best.at)) best = { family, at: match.index };
  }
  return best?.family ?? "other";
}

const MONOCHROME: ReadonlySet<ColorFamily> = new Set(["black", "white", "grey"]);
const SIX_MONTHS_DAYS = 183;
const TOP = 3;
const BRAND_SLOTS = 5;

function shares<Key extends string>(counts: ReadonlyMap<Key, number>, total: number): Share<Key>[] {
  return [...counts]
    .filter(([, count]) => count > 0)
    .map(([key, count]) => ({ key, count, share: total > 0 ? count / total : 0 }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

const dayNumber = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

export function wardrobeStats(garments: readonly StatsGarment[], days: readonly WornDay[], today: string): WardrobeStats {
  const byId = new Map(garments.map((garment) => [garment.id, garment]));
  const worn = new Map<string, { wears: number; lastWorn: string }>();
  const thisMonth = new Set<string>();
  let loggedDays = 0;
  for (const entry of days) {
    if (entry.day > today) continue;
    loggedDays += 1;
    for (const id of new Set(entry.garmentIds)) {
      if (!byId.has(id)) continue;
      const current = worn.get(id);
      worn.set(id, { wears: (current?.wears ?? 0) + 1, lastWorn: current && current.lastWorn > entry.day ? current.lastWorn : entry.day });
      if (entry.day.slice(0, 7) === today.slice(0, 7)) thisMonth.add(id);
    }
  }

  const pieces: PieceWear[] = garments.map((garment) => ({
    garment,
    wears: worn.get(garment.id)?.wears ?? 0,
    lastWorn: worn.get(garment.id)?.lastWorn ?? null,
  }));
  const todayNumber = dayNumber(today);
  const unusedSixMonths = pieces.filter(({ garment, lastWorn }) => {
    const since = lastWorn ?? ownedSince(garment);
    return todayNumber - dayNumber(since) > SIX_MONTHS_DAYS;
  }).length;

  const byWears = [...pieces].sort((a, b) => b.wears - a.wears || a.garment.name.localeCompare(b.garment.name));
  const mostWorn = byWears.filter((piece) => piece.wears > 0).slice(0, TOP);
  // Fewest wears first; among equals, the piece owned longest has had the most chances.
  const leastWorn = [...pieces]
    .sort((a, b) => a.wears - b.wears || a.garment.createdAt.localeCompare(b.garment.createdAt))
    .slice(0, TOP);
  const costPerWear = pieces
    .filter((piece) => piece.garment.purchasePrice != null && piece.wears > 0)
    .map((piece) => ({ ...piece, perWear: Math.round((piece.garment.purchasePrice as number) / piece.wears) }))
    .sort((a, b) => a.perWear - b.perWear);

  const count = <Key extends string>(keys: Iterable<Key>) => {
    const counts = new Map<Key, number>();
    for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
    return counts;
  };
  const categories = shares(count(garments.map((garment) => garment.category)), garments.length);
  const colors = shares(count(garments.map((garment) => colorFamily(garment.color))), garments.length);

  // Brands are free text too: compared without case or surrounding spaces, shown as first written.
  const brandNames = new Map<string, string>();
  const brandKeys = garments.flatMap((garment) => {
    const name = garment.brand?.trim();
    if (!name) return [];
    const key = name.toLowerCase();
    if (!brandNames.has(key)) brandNames.set(key, name);
    return [key];
  });
  const brandShares = shares(count(brandKeys), brandKeys.length).map((share) => ({ ...share, key: brandNames.get(share.key) ?? share.key }));
  const rest = brandShares.slice(BRAND_SLOTS);
  const brands = rest.length > 0
    ? [...brandShares.slice(0, BRAND_SLOTS), {
        key: "Others",
        count: rest.reduce((sum, share) => sum + share.count, 0),
        share: rest.reduce((sum, share) => sum + share.share, 0),
      }]
    : brandShares;

  // Known styles count by key; the member's own words, like brands, without case.
  const styled = garments.filter((garment) => (garment.styles?.length ?? 0) > 0);
  const styleNames = new Map<string, string>();
  const styleKeys = styled.flatMap((garment) => (garment.styles ?? []).map((style) => {
    const key = (GARMENT_STYLES as readonly string[]).includes(style) ? style : style.toLowerCase();
    if (!styleNames.has(key)) styleNames.set(key, style);
    return key;
  }));
  const styles = shares(count(styleKeys), styled.length).map((share) => ({ ...share, key: styleNames.get(share.key) ?? share.key }));

  const monochromeShare = colors.filter((share) => MONOCHROME.has(share.key)).reduce((sum, share) => sum + share.share, 0);
  const summary = [
    ...(garments.length > 0 && monochromeShare >= 0.6 ? ["Monochrome"] : []),
    ...styles.filter((share) => share.share >= 0.2).slice(0, 2).map((share) => share.key),
  ];

  return {
    totalItems: garments.length,
    totalValue: garments.reduce((sum, garment) => sum + (garment.purchasePrice ?? 0), 0),
    pricedItems: garments.filter((garment) => garment.purchasePrice != null).length,
    wornThisMonth: thisMonth.size,
    unusedSixMonths,
    loggedDays,
    mostWorn,
    leastWorn,
    costPerWear,
    categories,
    colors,
    brands,
    styles,
    styledItems: styled.length,
    summary,
  };
}
