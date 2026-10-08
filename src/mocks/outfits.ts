import type { Outfit } from "@/features/outfits/types";

export const mockOutfits = [
  {
    id: "outfit_city_monochrome",
    ownerId: "user_cielo",
    name: "City Monochrome",
    garmentIds: [
      "garment_black_wool_coat",
      "garment_white_poplin_shirt",
      "garment_graphite_trousers",
      "garment_square_boots",
    ],
    createdAt: "2026-09-15T09:00:00.000Z",
    updatedAt: "2026-09-15T09:00:00.000Z",
  },
  {
    id: "outfit_signal_layer",
    ownerId: "user_cielo",
    name: "Signal Layer",
    garmentIds: [
      "garment_slate_blazer",
      "garment_acid_knit",
      "garment_ink_denim",
      "garment_mesh_trainers",
    ],
    createdAt: "2026-09-16T09:00:00.000Z",
    updatedAt: "2026-09-16T09:00:00.000Z",
  },
  {
    id: "outfit_evening_column",
    ownerId: "user_cielo",
    name: "Evening Column",
    garmentIds: [
      "garment_column_dress",
      "garment_square_boots",
      "garment_structural_tote",
    ],
    createdAt: "2026-09-17T09:00:00.000Z",
    updatedAt: "2026-09-17T09:00:00.000Z",
  },
] as const satisfies readonly Outfit[];
