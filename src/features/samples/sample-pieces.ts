import type { CreateCurrentMemberGarmentInput } from "@/features/garments/repositories/current-member-garment-repository";

// The pieces a new account starts with (ADR 0044): one neutral look, so a first-time member can
// open a piece, compose it and see it on the model before adding their own. Each `asset` names a
// folder in ./assets holding front.webp and back.webp (1024 px square cutouts) and, when there is
// one, front-depth.png and back-depth.png (512 px depth maps aligned with the cutout).
export interface SamplePiece {
  readonly asset: string;
  readonly garment: CreateCurrentMemberGarmentInput;
}

export const SAMPLE_PIECES: readonly SamplePiece[] = [
  {
    asset: "black-wool-coat",
    garment: { name: "Long Wool Coat", brand: "Atelier Serein", category: "outerwear", color: "Black", material: "Wool", season: "winter" },
  },
  {
    asset: "white-poplin-shirt",
    garment: { name: "Oversized Poplin Shirt", brand: "Common Form", category: "tops", color: "White", material: "Cotton poplin", season: "all-season" },
  },
  {
    asset: "graphite-trousers",
    garment: { name: "Graphite Pleated Trousers", brand: "Atelier Serein", category: "bottoms", color: "Graphite", material: "Wool twill", season: "all-season" },
  },
  {
    asset: "mesh-trainers",
    garment: { name: "Technical Mesh Trainers", brand: "Signal Studio", category: "footwear", color: "Silver", material: "Mesh and rubber", season: "spring" },
  },
];

// Wears every sample piece, in the order above (outer layer first, like the demo looks).
export const SAMPLE_LOOK_NAME = "Sample look";
