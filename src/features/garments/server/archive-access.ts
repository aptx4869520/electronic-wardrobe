import "server-only";
import { memberTier } from "@/features/credits/member-room";
import { limitsFor } from "@/features/try-on/services/try-on-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// The archive is for Plus and Pro (owner, 2026-11-26), and for accounts without limits. After a
// downgrade the archive is hidden, not removed, until the member upgrades again.
export async function archiveAllowed(
  workspaceId: string,
  viewer: { readonly email?: string | null; readonly emailVerified?: boolean },
): Promise<boolean> {
  if (!limitsFor(viewer).charge) return true;
  const tier = await runPostgresTransaction((transaction) => memberTier(transaction, workspaceId));
  return tier === "plus" || tier === "pro";
}
