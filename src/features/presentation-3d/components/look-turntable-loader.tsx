"use client";

import dynamic from "next/dynamic";
import type { LookTurntableProps } from "@/features/presentation-3d/components/look-turntable";

// Three.js loads only when the look's 3D view is opened, never with the Compose page itself.
const LookTurntable = dynamic(() => import("@/features/presentation-3d/components/look-turntable"), {
  ssr: false,
});

export function LookTurntableLoader(props: LookTurntableProps) {
  return <LookTurntable {...props} />;
}
