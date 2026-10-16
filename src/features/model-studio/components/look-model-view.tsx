"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import type { StagePiece } from "@/features/model-studio/model-garments";

// Three.js loads only when the 360° view is opened, never with the Compose page itself.
const ModelStage = dynamic(() => import("@/features/model-studio/components/model-stage"), { ssr: false });

const ignore = () => {};

// The picked garments in 3D on Compose, stacked into an outfit: drag to turn, tap to see the back.
export function LookModelView({ pieces, fallback }: { readonly pieces: readonly StagePiece[]; readonly fallback: ReactNode }) {
  return <ModelStage pieces={pieces} flips={0} onLoadingChange={ignore} onInteract={ignore} fallback={fallback} />;
}
