"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { garmentImageServiceFor } from "@/features/media/server/garment-image-service";
import { createPostgresCurrentMemberOutfitRepository } from "@/features/outfits/repositories/postgres-current-member-outfit-repository";
import { DEMO_WARDROBE_SAMPLES } from "@/features/samples/sample-pieces";
import { isDemoImportEnabled } from "@/features/samples/server/demo-import";
import { seedSamplePieces } from "@/features/samples/server/seed-sample-pieces";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { getMessages } from "@/i18n/server";

export type ImportDemoResult =
  | { readonly ok: true; readonly pieces: number; readonly looks: number }
  | { readonly ok: false; readonly message: string };

// Adds the demo pieces and looks the member does not have yet as samples (ADR 0044 addendum).
export async function importDemoWardrobe(): Promise<ImportDemoResult> {
  const t = (await getMessages()).closet.demoImport;
  if (!isDemoImportEnabled()) return { ok: false, message: t.notAvailable };
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, message: t.signIn };
  const { context } = session;
  try {
    const result = await seedSamplePieces({
      garments: createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context),
      images: garmentImageServiceFor(context),
      outfits: createPostgresCurrentMemberOutfitRepository(runPostgresTransaction, context),
    }, DEMO_WARDROBE_SAMPLES);
    revalidatePath("/", "layout");
    return { ok: true, pieces: result.addedGarmentIds.length, looks: result.addedLooks };
  } catch (error) {
    console.warn("Demo import failed:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false, message: t.failed };
  }
}
