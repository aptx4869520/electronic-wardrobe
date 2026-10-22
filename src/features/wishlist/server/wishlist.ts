import "server-only";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { garmentImageServiceFor, isGarmentImageStorageConfigured } from "@/features/media/server/garment-image-service";
import { createPostgresSavedPieceRepository } from "@/features/wishlist/repositories/postgres-saved-piece-repository";
import { GARMENT_IMAGE_PLACEHOLDER } from "@/features/wardrobe/member-wardrobe";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

export interface WishlistPiece {
  readonly id: string;
  readonly name: string;
  readonly brand?: string;
  readonly color?: string;
  readonly imageUrl: string;
  readonly ownerId: string;
  readonly ownerName: string;
}

// The signed-in member's Wishlist (ADR 0045), with each piece's photo signed through its owner's
// workspace (the repository has already checked the member may see it). Null when unavailable.
export async function getWishlist(): Promise<readonly WishlistPiece[] | null> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return null;
  try {
    const saved = await createPostgresSavedPieceRepository(runPostgresTransaction, session.context.appUserId).list();
    const byOwner = new Map<string, { appUserId: string; workspaceId: string; ids: string[] }>();
    for (const piece of saved) {
      const group = byOwner.get(piece.workspaceId) ?? { appUserId: piece.ownerId, workspaceId: piece.workspaceId, ids: [] };
      group.ids.push(piece.garmentId);
      byOwner.set(piece.workspaceId, group);
    }
    const images = new Map<string, string>();
    if (isGarmentImageStorageConfigured()) {
      await Promise.all([...byOwner.values()].map(async (group) => {
        const urls = await garmentImageServiceFor({ appUserId: group.appUserId, workspaceId: group.workspaceId, role: "owner" })
          .readImageUrls(group.ids);
        for (const [id, set] of urls) images.set(id, set.front);
      }));
    }
    return saved.map((piece) => ({
      id: piece.garmentId,
      name: piece.name,
      brand: piece.brand ?? undefined,
      color: piece.color ?? undefined,
      imageUrl: images.get(piece.garmentId) ?? GARMENT_IMAGE_PLACEHOLDER,
      ownerId: piece.ownerId,
      ownerName: piece.ownerName,
    }));
  } catch {
    return null;
  }
}

// Which of a friend's pieces the member has saved, for the save buttons on their closet.
export async function savedAmong(garmentIds: readonly string[]): Promise<readonly string[]> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return [];
  try {
    return [...await createPostgresSavedPieceRepository(runPostgresTransaction, session.context.appUserId).savedAmong(garmentIds)];
  } catch {
    return [];
  }
}
