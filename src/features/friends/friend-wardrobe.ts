import "server-only";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresFriendRepository } from "@/features/friends/repositories/postgres-friend-repository";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import type { Garment } from "@/features/garments/types";
import type { Outfit } from "@/features/outfits/types";
import { keptTryOnPictures } from "@/features/try-on/server/kept-try-on-pictures";
import { visibleToFriends } from "@/features/friends/visible-to-friends";
import {
  garmentImageServiceFor,
  isGarmentImageStorageConfigured,
} from "@/features/media/server/garment-image-service";
import { createPostgresCurrentMemberOutfitRepository } from "@/features/outfits/repositories/postgres-current-member-outfit-repository";
import { loadMemberWardrobe } from "@/features/wardrobe/member-wardrobe";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

export type FriendWardrobe =
  | { readonly kind: "sign-in-required" }
  | { readonly kind: "not-found" }
  | { readonly kind: "unavailable" }
  | {
      readonly kind: "shared";
      readonly ownerId: string;
      readonly ownerName: string;
      readonly ownerAvatarUrl: string | null;
      readonly ownerBio: string | null;
      // Whether the member shares their own wardrobe back.
      readonly iShare: boolean;
      readonly garments: readonly Garment[];
      readonly looks: readonly Outfit[];
      // Try-on pictures already made for those looks, by look ID.
      readonly pictures: Readonly<Record<string, string>>;
    };

// A friend's wardrobe, read-only (ADR 0023). The friendship and the friend's choice to share are
// checked first; only then are their garments read, through the list and image-URL reads alone.
// A wardrobe the member may not see is reported as not found, so nobody can probe who exists.
export async function getFriendWardrobe(userId: string): Promise<FriendWardrobe> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") {
    return { kind: "sign-in-required" };
  }
  if (session.kind !== "authenticated") return { kind: "unavailable" };

  try {
    const shared = await createPostgresFriendRepository(runPostgresTransaction, session.context.appUserId)
      .sharedWorkspaceOf(userId);
    if (!shared) return { kind: "not-found" };

    // Bound to the friend's workspace for reading; no write method is reachable from here.
    const friendContext = { appUserId: shared.owner.id, workspaceId: shared.workspaceId, role: "owner" as const };
    const wardrobe = await loadMemberWardrobe({
      ownerId: shared.workspaceId,
      garments: createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, friendContext),
      outfits: createPostgresCurrentMemberOutfitRepository(runPostgresTransaction, friendContext),
      resolveImages: isGarmentImageStorageConfigured()
        ? (garments) => garmentImageServiceFor(friendContext).readImageUrls(garments.map((garment) => garment.id))
        : undefined,
    });
    // Pieces the friend keeps to themselves are left out, and so is any look that includes one.
    const { garments, looks } = visibleToFriends(wardrobe.garments, wardrobe.outfits);
    const pictures = await keptTryOnPictures(friendContext, looks, garments).catch(() => ({}));
    return {
      kind: "shared",
      ownerId: shared.owner.id,
      ownerName: shared.owner.displayName,
      ownerAvatarUrl: shared.owner.avatarUrl,
      ownerBio: shared.owner.bio,
      iShare: shared.iShare,
      garments,
      looks,
      pictures,
    };
  } catch {
    return { kind: "unavailable" };
  }
}
