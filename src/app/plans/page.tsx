import type { Metadata } from "next";
import { Suspense } from "react";
import { PlansView } from "@/features/payments/components/plans-view";
import { loadPlansPage } from "@/features/payments/plans-data";

export const metadata: Metadata = {
  title: "Points & plans — Electronic Wardrobe",
  description: "Points for try-ons, a monthly or yearly plan, and point packs.",
};

// Prices for everyone; a member also sees their points, plan and latest entries (ADR 0082).
async function CurrentPlans() {
  return <PlansView {...await loadPlansPage()} />;
}

export default function PlansRoute() {
  return (
    <Suspense fallback={null}>
      <CurrentPlans />
    </Suspense>
  );
}
