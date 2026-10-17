import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { Garment } from "@/features/garments/types";
import { FriendsPanel } from "@/features/friends/components/friends-panel";
import { getCurrentFriends } from "@/features/friends/current-friends";
import { ProfilePage } from "@/features/profile/components/profile-page";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";

export const metadata: Metadata = {
  title: "Profile — Electronic Wardrobe",
  description: "A summary of your personal garment archive and recorded looks.",
};

export const instant = false;

export default async function ProfileRoute() {
  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "demo") redirect("/login?next=/profile&reason=session");
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;

  const { garments, outfits, viewer } = wardrobe;
  const friends = await getCurrentFriends();
  const garmentById = new Map(garments.map((garment) => [garment.id, garment]));
  const profileOutfits = outfits.map((outfit) => ({
    outfit,
    garments: outfit.garmentIds
      .map((garmentId) => garmentById.get(garmentId))
      .filter((garment): garment is Garment => Boolean(garment)),
  }));

  return (
    <ProfilePage
      displayName={viewer.displayName ?? "Wardrobe owner"}
      garmentCount={garments.length}
      categoryCount={new Set(garments.map((garment) => garment.category)).size}
      outfits={profileOutfits}
      friends={friends ? (
        <FriendsPanel
          {...friends}
          // Suggested looks are made of the member's own pieces; show them with their pictures.
          suggestions={friends.suggestions.map((suggestion) => ({
            id: suggestion.id,
            fromName: suggestion.fromName,
            name: suggestion.name,
            note: suggestion.note,
            pieces: suggestion.garmentIds.flatMap((id) => {
              const garment = garmentById.get(id);
              return garment ? [{ id, name: garment.name, imageUrl: garment.imageUrl }] : [];
            }),
          }))}
        />
      ) : null}
    />
  );
}
