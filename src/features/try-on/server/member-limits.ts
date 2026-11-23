import "server-only";
import { memberTier } from "@/features/credits/member-room";
import { limitsFor } from "@/features/try-on/services/try-on-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// A member's try-on limits (ADR 0103): as limitsFor, and a Pro member is never held by the site's
// daily limit. FASHN has no paid queue, so "first in line" means the day's cap never stops them; their
// pictures still count toward it. A tier that cannot be read keeps the usual limits.
export async function tryOnLimitsFor(workspaceId: string, viewer: Parameters<typeof limitsFor>[0]): Promise<ReturnType<typeof limitsFor>> {
  const limits = limitsFor(viewer);
  if (limits.site === null) return limits;
  const tier = await runPostgresTransaction((transaction) => memberTier(transaction, workspaceId)).catch(() => "free" as const);
  return tier === "pro" ? { ...limits, site: null } : limits;
}
