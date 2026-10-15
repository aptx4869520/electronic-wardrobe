import type { Garment } from "@/features/garments/types";

// A member garment carries its back image explicitly. Demo garments store the front cutout in
// `imageUrl` and keep the matching back cutout beside it under /backs/. A garment without a
// back image shows its front on both sides.
export function garmentBackImageUrl(garment: Pick<Garment, "imageUrl" | "backImageUrl">): string {
  if (garment.backImageUrl) return garment.backImageUrl;
  if (garment.imageUrl.includes("/mock/garments/cutouts/")) {
    return garment.imageUrl.replace("/cutouts/", "/backs/");
  }
  return garment.imageUrl;
}
