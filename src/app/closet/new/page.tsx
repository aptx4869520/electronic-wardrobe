import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GarmentCreateForm } from "@/features/garments/components/garment-create-form";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";

export const metadata: Metadata = {
  title: "Add a piece — Electronic Wardrobe",
  description: "Add a garment to your wardrobe from your own photos.",
};

export const instant = false;
// Packshot, transparent removal and optional depth run within this request budget.
export const maxDuration = 120;

export default async function NewGarmentRoute() {
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") {
    redirect("/login?next=/closet/new&reason=session");
  }
  if (session.kind !== "authenticated") return <WardrobeUnavailable reason={session.kind} />;

  return <GarmentCreateForm />;
}
