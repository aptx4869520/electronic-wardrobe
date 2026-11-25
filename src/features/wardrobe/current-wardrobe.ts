import "server-only";
import { cache } from "react";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import type { AuthViewer } from "@/features/auth/types";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import type { Garment } from "@/features/garments/types";
import {
  garmentImageServiceFor,
  isGarmentImageStorageConfigured,
} from "@/features/media/server/garment-image-service";
import { createPostgresCurrentMemberOutfitRepository } from "@/features/outfits/repositories/postgres-current-member-outfit-repository";
import type { Outfit } from "@/features/outfits/types";
import { loadMemberWardrobe } from "@/features/wardrobe/member-wardrobe";
import { repositories } from "@/lib/data/repositories";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// The owner of the read-only demo wardrobe that signed-out visitors browse (ADR 0011).
export const DEMO_WARDROBE_OWNER_ID = "user_cielo";

export type WardrobeUnavailableReason =
  | "database-not-configured"
  | "data-integrity-error"
  | "unavailable";

export type CurrentWardrobe =
  | {
      readonly kind: "demo";
      readonly garments: readonly Garment[];
      readonly outfits: readonly Outfit[];
    }
  | {
      readonly kind: "member";
      readonly viewer: AuthViewer;
      readonly ownerId: string;
      readonly garments: readonly Garment[];
      // The archive (owner, 2026-11-26), for old looks and the archive list.
      readonly archived: readonly Garment[];
      readonly outfits: readonly Outfit[];
    }
  | { readonly kind: "unavailable"; readonly reason: WardrobeUnavailableReason };

async function loadDemoWardrobe(): Promise<CurrentWardrobe> {
  const [garments, outfits] = await Promise.all([
    repositories.garments.getByOwnerId(DEMO_WARDROBE_OWNER_ID),
    repositories.outfits.getByOwnerId(DEMO_WARDROBE_OWNER_ID),
  ]);
  return { kind: "demo", garments, outfits };
}

// Signed-out visitors (and a deployment without Firebase) see the demo wardrobe. A signed-in
// member always sees their own workspace; if it cannot be loaded they get an error state, never
// the demo, so nobody mistakes the demo for their own data.
export const getCurrentWardrobe = cache(async (): Promise<CurrentWardrobe> => {
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "unauthenticated" || session.kind === "auth-not-configured") {
    return loadDemoWardrobe();
  }
  if (session.kind !== "authenticated") return { kind: "unavailable", reason: session.kind };

  try {
    const { context } = session;
    const wardrobe = await loadMemberWardrobe({
      ownerId: context.workspaceId,
      garments: createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context),
      outfits: createPostgresCurrentMemberOutfitRepository(runPostgresTransaction, context),
      withArchive: true,
      // Without Storage configured, member garments show the placeholder image.
      resolveImages: isGarmentImageStorageConfigured()
        ? (garments) => garmentImageServiceFor(context).readImageUrls(garments.map((garment) => garment.id))
        : undefined,
    });
    return {
      kind: "member",
      viewer: session.viewer,
      ownerId: context.workspaceId,
      ...wardrobe,
    };
  } catch {
    return { kind: "unavailable", reason: "unavailable" };
  }
});
