import type { Metadata } from "next";
import { Suspense } from "react";
import { ModelStudio } from "@/features/model-studio/components/model-studio";

export const metadata: Metadata = {
  title: "Model — Electronic Wardrobe",
  description: "Put together 3D pieces from the demo wardrobe and turn the look all the way around.",
};

// The studio reads the look from the query string, so it renders after the static shell.
export default function ModelRoute() {
  return (
    <Suspense fallback={null}>
      <ModelStudio />
    </Suspense>
  );
}
