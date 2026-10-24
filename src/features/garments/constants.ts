export const GARMENT_CATEGORIES = [
  "outerwear",
  "tops",
  "bottoms",
  "dresses",
  "footwear",
  "bags",
  "accessories",
] as const;

// What kind of bag or accessory a piece is (ADR 0047): chosen when adding one, optional, and the
// try-on shows each kind the way it is worn. Must match garments_subcategory_check.
export const GARMENT_SUBCATEGORIES = {
  bags: ["tote", "handbag", "shoulder", "crossbody", "clutch", "backpack", "belt-bag"],
  accessories: ["hat", "scarf", "belt", "sunglasses", "necklace", "gloves", "other"],
} as const;

export const SUBCATEGORY_LABELS: Record<string, string> = {
  tote: "Tote",
  handbag: "Handbag",
  shoulder: "Shoulder bag",
  crossbody: "Crossbody",
  clutch: "Clutch",
  backpack: "Backpack",
  "belt-bag": "Belt bag",
  hat: "Hat",
  scarf: "Scarf",
  belt: "Belt",
  sunglasses: "Sunglasses",
  necklace: "Necklace",
  gloves: "Gloves",
  other: "Other",
};

export function subcategoriesOf(category: string): readonly string[] {
  return (GARMENT_SUBCATEGORIES as Record<string, readonly string[]>)[category] ?? [];
}

export function isSubcategoryOf(category: string, subcategory: string | null | undefined): boolean {
  return subcategory == null || subcategoriesOf(category).includes(subcategory);
}

export const GARMENT_SEASONS = [
  "spring",
  "summer",
  "autumn",
  "winter",
  "all-season",
] as const;

// A piece's style (ADR 0048 and its addendum): one of these, stored by key, or the member's own word
// (1–30 characters). Older pieces may carry up to three; new saves write one.
export const GARMENT_STYLES = ["minimal", "avant-garde", "formal", "casual", "street", "vintage", "sporty", "romantic"] as const;
export const MAX_GARMENT_STYLES = 1;
export const MAX_STYLE_LENGTH = 30;
export const STYLE_LABELS: Record<(typeof GARMENT_STYLES)[number], string> = {
  minimal: "Minimal",
  "avant-garde": "Avant-garde",
  formal: "Formal",
  casual: "Casual",
  street: "Street",
  vintage: "Vintage",
  sporty: "Sporty",
  romantic: "Romantic",
};
const isKnownStyle = (value: string): value is (typeof GARMENT_STYLES)[number] =>
  (GARMENT_STYLES as readonly string[]).includes(value);

// How a style reads: the list's label, or the member's own word as they wrote it.
export const styleLabel = (style: string) => (isKnownStyle(style) ? STYLE_LABELS[style] : style);

// What is stored for what the member typed or picked: a known style's key when it names one (in any
// case, by key or label), otherwise the trimmed words; null when empty or too long.
export function normalizeStyle(input: string): string | null {
  const text = input.trim().replace(/\s+/g, " ");
  if (!text || text.length > MAX_STYLE_LENGTH) return null;
  const lower = text.toLowerCase();
  const known = GARMENT_STYLES.find((style) => style === lower || STYLE_LABELS[style].toLowerCase() === lower);
  return known ?? text;
}

// Prices are whole New Taiwan dollars for now.
export const MAX_PURCHASE_PRICE = 10_000_000;
export const formatPrice = (value: number) => `NT$${value.toLocaleString("en-US")}`;
