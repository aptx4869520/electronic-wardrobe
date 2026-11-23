import "server-only";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { roomFor } from "@/features/credits/member-room";
import type { RoomKind } from "@/features/credits/pricing";
import { limitsFor } from "@/features/try-on/services/try-on-service";
import { getMessages } from "@/i18n/server";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// Before adding a piece, packing list or wish (ADR 0102): the sentence to show when the member's plan
// is full, or null to go ahead. Signing in is the action's own check; a count that cannot be read
// lets the add through rather than blocking the member.
export async function fullMessage(kind: RoomKind): Promise<string | null> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return null;
  try {
    const room = await roomFor(runPostgresTransaction, session.context.workspaceId, kind, !limitsFor(session.viewer).charge);
    if (room.kind === "ok") return null;
    return (await getMessages()).common.limits[kind](room.limit);
  } catch (error) {
    console.warn("Plan limit could not be read:", (error as Error)?.name, (error as Error)?.message);
    return null;
  }
}
