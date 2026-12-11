import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GarmentCreateForm } from "@/features/garments/components/garment-create-form";
import { ownBrands } from "@/features/garments/constants";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { PriceScope } from "@/features/preferences/components/price-format";
import { memberCurrency } from "@/features/preferences/server/member-preferences";

export const metadata: Metadata = {
  title: "Add a piece — Ordrobe",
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

  // The brands the member has written in before, offered in the Brand list, and whether this is their
  // first piece (the photo guide then opens by itself); the form works without either.
  let brands: string[] = [];
  let firstPiece = false;
  try {
    const garments = createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, session.context);
    const [written, hasOwn] = await Promise.all([garments.brands(), garments.hasOwnPieces()]);
    brands = ownBrands(written);
    firstPiece = !hasOwn;
  } catch (error) {
    console.warn("Own brands not loaded:", (error as Error)?.name);
  }
  // The price field names the member's currency (owner, 2026-11-23).
  const currency = await memberCurrency(session.context.workspaceId);
  return <PriceScope currency={currency}><GarmentCreateForm ownBrands={brands} firstPiece={firstPiece} /></PriceScope>;
}
