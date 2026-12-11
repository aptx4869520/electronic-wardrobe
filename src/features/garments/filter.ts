import { GARMENT_CATEGORIES } from "@/features/garments/constants";
import { collectionSearchText } from "@/features/garments/collection";
import type { Garment, GarmentCategory } from "@/features/garments/types";

export type GarmentFilter = GarmentCategory | "all";

export const GARMENT_FILTERS: readonly GarmentFilter[] = [
  "all",
  ...GARMENT_CATEGORIES,
];

export const GARMENT_FILTER_LABELS: Record<GarmentFilter, string> = {
  all: "All",
  outerwear: "Outerwear",
  tops: "Tops",
  bottoms: "Bottoms",
  dresses: "Dresses",
  // Stored as footwear; shown as Shoes (owner, 2026-11-19).
  footwear: "Shoes",
  bags: "Bags",
  accessories: "Accessories",
};

export function parseGarmentFilter(value: string | null): GarmentFilter {
  return GARMENT_FILTERS.includes(value as GarmentFilter)
    ? (value as GarmentFilter)
    : "all";
}

export function countGarmentsByFilter(
  garments: readonly Garment[],
  filter: GarmentFilter,
) {
  return filter === "all"
    ? garments.length
    : garments.filter((garment) => garment.category === filter).length;
}

function normalizeSearchValue(value: string) {
  return value.normalize("NFKD").toLocaleLowerCase("en");
}

export function matchesGarmentSearch(garment: Garment, query: string) {
  const tokens = normalizeSearchValue(query).trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const searchableText = normalizeSearchValue([
    garment.name,
    garment.brand,
    garment.color,
    garment.material,
    collectionSearchText(garment.collection),
    garment.styleNumber,
    garment.category,
    GARMENT_FILTER_LABELS[garment.category],
  ].filter(Boolean).join(" "));

  return tokens.every((token) => searchableText.includes(token));
}
