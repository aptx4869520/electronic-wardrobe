import type { Garment } from "@/features/garments/types";

// Demo garments store the front cutout in `imageUrl`; the matching back cutout sits beside it
// under /backs/. This mirrors the media model's `front` and `back` image roles until garments
// are read from PostgreSQL assets.
export function garmentBackImageUrl(garment: Pick<Garment, "imageUrl">): string {
  return garment.imageUrl.replace("/cutouts/", "/backs/");
}
