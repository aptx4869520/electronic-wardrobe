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
