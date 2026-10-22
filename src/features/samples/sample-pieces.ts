import type { CreateCurrentMemberGarmentInput } from "@/features/garments/repositories/current-member-garment-repository";

// The demo wardrobe as pieces a member can own (ADR 0044). Each key names a folder in ./assets
// holding front.webp and back.webp (1024 px square cutouts) and, when there is one,
// front-depth.png and back-depth.png (512 px depth maps aligned with the cutout).
export const SAMPLE_PIECES = {
  "black-wool-coat": { name: "Long Wool Coat", brand: "Atelier Serein", category: "outerwear", color: "Black", material: "Wool", season: "winter" },
  "slate-blazer": { name: "Slate Blazer", brand: "Form No. 8", category: "outerwear", color: "Slate", material: "Wool blend", season: "all-season" },
  "white-poplin-shirt": { name: "Oversized Poplin Shirt", brand: "Common Form", category: "tops", color: "White", material: "Cotton poplin", season: "all-season" },
  "acid-rib-knit": { name: "Acid Rib Knit", brand: "Signal Studio", category: "tops", color: "Acid green", material: "Merino wool", season: "autumn" },
  "graphite-trousers": { name: "Graphite Pleated Trousers", brand: "Atelier Serein", category: "bottoms", color: "Graphite", material: "Wool twill", season: "all-season" },
  "ink-denim": { name: "Wide Ink Denim", brand: "Common Form", category: "bottoms", color: "Ink blue", material: "Denim", season: "all-season" },
  "column-dress": { name: "Column Dress", brand: "Form No. 8", category: "dresses", color: "Black", material: "Viscose crepe", season: "all-season" },
  "square-toe-boots": { name: "Square-Toe Boots", brand: "Object 17", category: "footwear", color: "Black", material: "Leather", season: "autumn" },
  "mesh-trainers": { name: "Technical Mesh Trainers", brand: "Signal Studio", category: "footwear", color: "Silver", material: "Mesh and rubber", season: "spring" },
  "structural-tote": { name: "Structural Tote", brand: "Object 17", category: "bags", subcategory: "tote", color: "Bone", material: "Recycled nylon", season: "all-season" },
} as const satisfies Record<string, CreateCurrentMemberGarmentInput>;

export type SampleAsset = keyof typeof SAMPLE_PIECES;

export interface SampleSet {
  readonly pieces: readonly SampleAsset[];
  // Each look wears its pieces in this order (outer layer first, like the demo looks).
  readonly looks: readonly { readonly name: string; readonly pieces: readonly SampleAsset[] }[];
}

// What a new account starts with: one neutral look.
export const NEW_ACCOUNT_SAMPLES: SampleSet = {
  pieces: ["black-wool-coat", "white-poplin-shirt", "graphite-trousers", "mesh-trainers"],
  looks: [{ name: "Sample look", pieces: ["black-wool-coat", "white-poplin-shirt", "graphite-trousers", "mesh-trainers"] }],
};

// The whole demo wardrobe, for testing with a real account (Profile → Account, shown only where
// DEMO_IMPORT_ENABLED=1).
export const DEMO_WARDROBE_SAMPLES: SampleSet = {
  pieces: Object.keys(SAMPLE_PIECES) as SampleAsset[],
  looks: [
    { name: "City Monochrome", pieces: ["black-wool-coat", "white-poplin-shirt", "graphite-trousers", "square-toe-boots"] },
    { name: "Signal Layer", pieces: ["slate-blazer", "acid-rib-knit", "ink-denim", "mesh-trainers"] },
    { name: "Evening Column", pieces: ["column-dress", "square-toe-boots", "structural-tote"] },
  ],
};
