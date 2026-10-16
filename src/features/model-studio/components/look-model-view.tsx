"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import type { ModelLook } from "@/features/model-studio/model-garments";

// Three.js loads only when the 360° view is opened, never with the Compose page itself.
const ModelStage = dynamic(() => import("@/features/model-studio/components/model-stage"), { ssr: false });

const ignore = () => {};

// The demo garments' 3D models on Compose (moved from the Model page): drag to turn, tap to see
// the back. Used when every picked garment has a 3D model; otherwise Compose shows its cards.
export function LookModelView({ look, fallback }: { readonly look: ModelLook; readonly fallback: ReactNode }) {
  return <ModelStage look={look} sizes={{}} flips={0} onLoadingChange={ignore} onInteract={ignore} fallback={fallback} />;
}
