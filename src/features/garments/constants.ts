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
// try-on shows each kind the way it is worn. Bottoms and sleeveless tops have kinds too (ADR 0052):
// the try-on lays trousers and tops on by code from their sizes; tops have long or short sleeves and
// outerwear may be a blazer or a jacket (ADR 0088), drawn as such where its sizes are measured. Must match garments_subcategory_check.
export const GARMENT_SUBCATEGORIES = {
  bags: ["tote", "handbag", "shoulder", "crossbody", "clutch", "backpack", "belt-bag"],
  accessories: ["hat", "scarf", "belt", "sunglasses", "necklace", "gloves", "other"],
  bottoms: ["trousers", "shorts", "mini-skirt", "midi-skirt", "maxi-skirt"],
  tops: ["long-sleeve", "short-sleeve", "sleeveless"],
  outerwear: ["blazer", "jacket", "sleeveless"],
  dresses: ["sleeveless", "short-sleeve", "long-sleeve"],
  // Shoes (owner, 2026-11-19): the everyday kinds and the ones fashion follows; shown as kinds only.
  footwear: ["sneakers", "loafers", "oxfords", "mary-janes", "ballet-flats", "mules", "slingbacks", "heels", "sandals", "slides", "clogs", "ankle-boots", "chelsea-boots", "knee-boots", "western-boots", "combat-boots"],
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
  trousers: "Trousers",
  skirt: "Skirt",
  "sneakers": "Sneakers",
  "loafers": "Loafers",
  "oxfords": "Oxfords & derbies",
  "mary-janes": "Mary Janes",
  "ballet-flats": "Ballet flats",
  "mules": "Mules",
  "slingbacks": "Slingbacks",
  "heels": "Heels & pumps",
  "sandals": "Sandals",
  "slides": "Slides",
  "clogs": "Clogs",
  "ankle-boots": "Ankle boots",
  "chelsea-boots": "Chelsea boots",
  "knee-boots": "Knee-high boots",
  "western-boots": "Western boots",
  "combat-boots": "Combat boots",
  "mini-skirt": "Mini skirt",
  "midi-skirt": "Midi skirt",
  "maxi-skirt": "Maxi skirt",
  shorts: "Shorts",
  sleeveless: "Sleeveless",
  "long-sleeve": "Long sleeve",
  "short-sleeve": "Short sleeve",
  blazer: "Blazer",
  jacket: "Jacket",
};

// A kind's name where it is chosen or shown. Sleeveless is stored once for both categories but named
// for what it is in each: a tank top among tops, a vest among outerwear (owner, 2026-11-19).
export function subcategoryLabel(category: string, subcategory: string): string {
  if (subcategory === "sleeveless") return category === "outerwear" ? "Vest" : category === "tops" ? "Tank top" : "Sleeveless";
  return SUBCATEGORY_LABELS[subcategory] ?? subcategory;
}

// The name of a piece with no kind, where that is a kind in itself: outerwear with none is a coat (drawn
// and laid on as one), so the choice starts there (owner, 2026-11-19). Null elsewhere.
export function noKindLabel(category: string): string | null {
  return category === "outerwear" ? "Coat" : null;
}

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

export const SEASON_LABELS: Record<(typeof GARMENT_SEASONS)[number], string> = {
  spring: "Spring",
  summer: "Summer",
  autumn: "Autumn",
  winter: "Winter",
  "all-season": "All seasons",
};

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

// Brands offered in the Brand list (owner, 2026-10-24); any other is written in. Fast fashion and
// local labels first, then sport, then luxury, as people reach for them.
export const GARMENT_BRANDS = [
  "ZARA", "UNIQLO", "H&M", "GU", "COS", "Mango", "Massimo Dutti", "Pull&Bear", "Bershka", "Stradivarius",
  "Arket", "& Other Stories", "Weekday", "MUJI", "Gap", "Levi's", "NET", "lativ",
  "Nike", "adidas", "New Balance", "Converse", "Vans", "Puma", "Lululemon", "The North Face", "Patagonia", "Arc'teryx",
  "Ralph Lauren", "Tommy Hilfiger", "Calvin Klein", "Lacoste", "Coach", "Michael Kors", "Acne Studios",
  "Gucci", "Prada", "Louis Vuitton", "Chanel", "Dior", "Hermès", "Balenciaga", "Bottega Veneta", "Saint Laurent", "Burberry",
] as const;

// Colours offered in the Color list, each with the square shown beside it; any other is written in.
// The names are ones the dashboard reads into colour families (wardrobe-stats.ts).
export const GARMENT_COLORS: readonly { readonly name: string; readonly swatch: string }[] = [
  { name: "Black", swatch: "#141414" },
  { name: "White", swatch: "#fafaf8" },
  { name: "Off-white", swatch: "#f1ece0" },
  { name: "Grey", swatch: "#8c8c8a" },
  { name: "Charcoal", swatch: "#3b3b3b" },
  { name: "Beige", swatch: "#d9c8a9" },
  { name: "Camel", swatch: "#c09a6b" },
  { name: "Brown", swatch: "#6b4a33" },
  { name: "Khaki", swatch: "#a89f73" },
  { name: "Olive", swatch: "#6b6b3b" },
  { name: "Green", swatch: "#3f7d4f" },
  { name: "Navy", swatch: "#1f2a4b" },
  { name: "Blue", swatch: "#3d6fb6" },
  { name: "Light blue", swatch: "#a9c6e8" },
  { name: "Denim", swatch: "#4b6483" },
  { name: "Red", swatch: "#b8332b" },
  { name: "Burgundy", swatch: "#6e1f2f" },
  { name: "Pink", swatch: "#e8a6b8" },
  { name: "Purple", swatch: "#6d4d8f" },
  { name: "Yellow", swatch: "#e9c64b" },
  { name: "Orange", swatch: "#e07b30" },
  { name: "Silver", swatch: "linear-gradient(135deg, #e6e7e8, #9fa2a5)" },
  { name: "Gold", swatch: "linear-gradient(135deg, #ecd58c, #b38b2e)" },
  { name: "Multicolor", swatch: "conic-gradient(#d9534f, #e9c64b, #3f7d4f, #3d6fb6, #6d4d8f, #d9534f)" },
];

// Brand and colour are free text (up to 120 characters). Words that name a listed one, in any case
// and spacing ("h & m", "light  BLUE"), are stored as the list writes it; others as typed, trimmed.
const listKey = (text: string) => text.toLowerCase().replace(/[\s&'.-]+/g, "");
function normalizeFromList(input: string, list: readonly string[], max: number): string | null {
  const text = input.trim().replace(/\s+/g, " ");
  if (!text || text.length > max) return null;
  return list.find((name) => listKey(name) === listKey(text)) ?? text;
}
export const normalizeBrand = (input: string) => normalizeFromList(input, GARMENT_BRANDS, 120);
export const normalizeColor = (input: string) => normalizeFromList(input, GARMENT_COLORS.map((color) => color.name), 120);

// The brands a member has written in on their pieces, offered in the Brand list after the common ones
// (owner, 2026-11-16: a brand added once is not typed again). Each once, in A–Z order, none that the
// common list already has.
export function ownBrands(brands: readonly (string | null | undefined)[]): string[] {
  const seen = new Map<string, string>();
  for (const brand of brands) {
    const name = brand ? normalizeBrand(brand) : null;
    if (!name || GARMENT_BRANDS.some((listed) => listed === name)) continue;
    if (!seen.has(listKey(name))) seen.set(listKey(name), name);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

// Materials offered in the Material list (owner, 2026-10-27); any other is written in, like Brand.
export const GARMENT_MATERIALS = [
  "Cotton", "Linen", "Wool", "Cashmere", "Silk", "Denim", "Leather", "Suede", "Polyester", "Nylon",
  "Viscose", "Lyocell", "Acrylic", "Knit", "Fleece", "Down", "Canvas", "Corduroy", "Velvet", "Satin",
] as const;
export const normalizeMaterial = (input: string) => normalizeFromList(input, GARMENT_MATERIALS, 120);

// The size on a piece's tag (ADR 0091): letters and numbers for clothes, European numbered sizes 36 to
// 50 (owner, 2026-11-20), with F for one size; EU sizes for shoes. Any other is written in. Bags keep none.
export const CLOTHING_SIZES = ["XS", "S", "M", "L", "XL", "1", "2", "3", "4", "36", "38", "40", "42", "44", "46", "48", "50", "F"] as const;
export const SHOE_SIZES = Array.from({ length: 13 }, (_, i) => `EU ${34 + i}`);
export const MAX_SIZE_LENGTH = 20;
export const keepsSize = (category: string) => category !== "bags";
export const sizeChoicesFor = (category: string): readonly string[] => (category === "footwear" ? SHOE_SIZES : CLOTHING_SIZES);
export const sizeLabel = (size: string) => (size === "F" ? "F / OS" : size);
const ONE_SIZE = new Set(["f", "os", "one size", "onesize", "free", "free size", "f / os"]);
// A written size made tidy: one-size words become F, a shoe's bare number gets "EU", a listed size its
// listed spelling. Null when empty or too long.
export function normalizeSize(input: string, category: string): string | null {
  const text = input.trim().replace(/\s+/g, " ");
  if (!text || text.length > MAX_SIZE_LENGTH) return null;
  if (ONE_SIZE.has(text.toLowerCase())) return "F";
  if (category === "footwear" && /^\d{2}(\.5)?$/.test(text)) return `EU ${text}`;
  return sizeChoicesFor(category).find((size) => listKey(size) === listKey(text)) ?? text;
}

// Prices are whole New Taiwan dollars for now.
export const MAX_PURCHASE_PRICE = 10_000_000;
export const formatPrice = (value: number) => `NT$${value.toLocaleString("en-US")}`;
