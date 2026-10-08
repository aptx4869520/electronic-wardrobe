import { GARMENT_CATEGORIES } from "@/features/garments/constants";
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
  footwear: "Footwear",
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
