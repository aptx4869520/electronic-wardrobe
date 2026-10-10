import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getOwnerSession } from "@/features/auth/session";
import type { Garment } from "@/features/garments/types";
import { ProfilePage } from "@/features/profile/components/profile-page";
import { repositories } from "@/lib/data/repositories";

export const metadata: Metadata = {
  title: "Profile — Electronic Wardrobe",
  description: "A summary of Cielo's personal garment archive and recorded looks.",
};

export const instant = false;

export default async function ProfileRoute() {
  const session = await getOwnerSession();
  if (session.kind === "unauthenticated") redirect("/login?next=/profile&reason=session");
  if (session.kind === "not-configured") redirect("/login?next=/profile&reason=not-configured");
  if (session.kind === "account-not-linked") redirect("/login?next=/profile&reason=session");
  if (session.kind === "unavailable") redirect("/login?next=/profile&reason=unavailable");

  const ownerId = session.ownerId;
  const [user, garments, outfits] = await Promise.all([
    repositories.users.getById(ownerId),
    repositories.garments.getByOwnerId(ownerId),
    repositories.outfits.getByOwnerId(ownerId),
  ]);
  if (!user) notFound();

  const garmentById = new Map(garments.map((garment) => [garment.id, garment]));
  const profileOutfits = outfits.map((outfit) => ({
    outfit,
    garments: outfit.garmentIds
      .map((garmentId) => garmentById.get(garmentId))
      .filter((garment): garment is Garment => Boolean(garment)),
  }));

  return (
    <ProfilePage
      user={user}
      garmentCount={garments.length}
      categoryCount={new Set(garments.map((garment) => garment.category)).size}
      outfits={profileOutfits}
    />
  );
}
