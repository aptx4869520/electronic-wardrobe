import type { Garment } from "@/features/garments/types";

export type GarmentSelection =
  | { readonly kind: "closed" }
  | { readonly kind: "resolved"; readonly garment: Garment }
  | { readonly kind: "unavailable" };

export function resolveGarmentSelection(
  accessibleGarments: readonly Garment[],
  requestedIds: readonly string[],
): GarmentSelection {
  if (requestedIds.length === 0) return { kind: "closed" };
  if (requestedIds.length !== 1 || requestedIds[0].trim() === "") {
    return { kind: "unavailable" };
  }

  const garment = accessibleGarments.find((candidate) => candidate.id === requestedIds[0]);
  return garment ? { kind: "resolved", garment } : { kind: "unavailable" };
}
