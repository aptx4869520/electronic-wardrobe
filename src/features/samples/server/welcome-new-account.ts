import "server-only";
import type { VerifiedIdentityProfile } from "@/features/auth/services/bootstrap-personal-workspace";
import { bootstrapPersonalWorkspaceReporting, fillMissingProfile } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { garmentImageServiceFor } from "@/features/media/server/garment-image-service";
import { createPostgresCurrentMemberOutfitRepository } from "@/features/outfits/repositories/postgres-current-member-outfit-repository";
import { recordSignUpReferral } from "@/features/referrals/server/record-sign-up-referral";
import { NEW_ACCOUNT_SAMPLES } from "@/features/samples/sample-pieces";
import { seedSamplePieces } from "@/features/samples/server/seed-sample-pieces";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// At sign-in: creates the member's account if this is their first visit and, only then, gives it
// the sample pieces (ADR 0044); for a returning member, fills a missing name or picture from Google or
// GitHub. A referral code given while signing up is recorded too (ADR 0110). Never throws; the sign-in goes on without them, and the account
// is created on the next page anyway if the database was out of reach here.
export async function welcomeNewAccount(identity: VerifiedIdentityProfile): Promise<void> {
  try {
    const { context, created } = await bootstrapPersonalWorkspaceReporting(runPostgresTransaction, identity);
    await recordSignUpReferral(context, identity.providerSubject);
    if (!created) {
      // A returning member who has since linked Google or GitHub: fill a missing name or picture.
      if (identity.loadProfile) await fillMissingProfile(runPostgresTransaction, context.appUserId, identity.loadProfile);
      return;
    }
    await seedSamplePieces({
      garments: createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context),
      images: garmentImageServiceFor(context),
      outfits: createPostgresCurrentMemberOutfitRepository(runPostgresTransaction, context),
    }, NEW_ACCOUNT_SAMPLES);
  } catch (error) {
    console.warn("Sample pieces skipped:", (error as Error)?.name, (error as Error)?.message);
  }
}
