"use client";

import dynamic from "next/dynamic";
import type { GarmentTurntableProps } from "@/features/presentation-3d/components/garment-turntable";

// Three.js loads only when a garment's 3D view is opened, never with the closet itself.
const GarmentTurntable = dynamic(() => import("@/features/presentation-3d/components/garment-turntable"), {
  ssr: false,
});

export function GarmentTurntableLoader(props: GarmentTurntableProps) {
  return <GarmentTurntable {...props} />;
}
