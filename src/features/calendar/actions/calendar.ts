"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { isCalendarDay, type CalendarDay } from "@/features/calendar/calendar-day";
import { createPostgresOutfitCalendarRepository } from "@/features/calendar/repositories/postgres-outfit-calendar-repository";
import { createPostgresCurrentMemberOutfitRepository } from "@/features/outfits/repositories/postgres-current-member-outfit-repository";
import { RepositoryValidationError } from "@/lib/errors/repository-error";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { getMessages } from "@/i18n/server";

export type CalendarActionResult =
  | { readonly ok: true; readonly day: CalendarDay | null }
  | { readonly ok: false; readonly message: string };

async function memberContext() {
  const session = await getPersonalWorkspaceSession();
  return session.kind === "authenticated" ? session.context : null;
}

// The member's language, read when an action runs; each action answers in it.
async function texts() {
  const t = (await getMessages()).compose.calendarActions;
  return { t, SIGN_IN: { ok: false, message: t.signIn } as const, UNAVAILABLE: { ok: false, message: t.unavailable } as const };
}

// Puts one of the member's saved looks on a day (ADR 0043), replacing what was there. The pieces are
// copied from the look as it is now.
export async function setCalendarDay(input: unknown): Promise<CalendarActionResult> {
  const { t, SIGN_IN, UNAVAILABLE } = await texts();
  const { day, lookId, note } = (input ?? {}) as { day?: unknown; lookId?: unknown; note?: unknown };
  if (!isCalendarDay(day) || typeof lookId !== "string" || lookId.length > 128) {
    return { ok: false, message: t.dayOrLookNotFound };
  }
  const context = await memberContext();
  if (!context) return SIGN_IN;
  try {
    const look = await createPostgresCurrentMemberOutfitRepository(runPostgresTransaction, context).getById(lookId);
    if (!look || look.garmentIds.length === 0) return { ok: false, message: t.lookNotFound };
    const saved = await createPostgresOutfitCalendarRepository(runPostgresTransaction, context).setDay({
      day,
      garmentIds: look.garmentIds,
      outfitId: look.id,
      lookName: look.name,
      note: typeof note === "string" ? note : null,
    });
    revalidatePath("/calendar");
    return { ok: true, day: saved };
  } catch (error) {
    if (error instanceof RepositoryValidationError) return { ok: false, message: t.lookNotPlaced };
    console.warn("Calendar update failed:", (error as Error)?.name, (error as Error)?.message);
    return UNAVAILABLE;
  }
}

// One piece marked worn on a day (ADR 0099), from the piece itself, without saving a look first.
export async function wearPieceOnDay(input: unknown): Promise<CalendarActionResult> {
  const { t, SIGN_IN, UNAVAILABLE } = await texts();
  const { day, garmentId } = (input ?? {}) as { day?: unknown; garmentId?: unknown };
  if (!isCalendarDay(day) || typeof garmentId !== "string" || garmentId.length > 128) {
    return { ok: false, message: t.dayOrPieceNotFound };
  }
  const context = await memberContext();
  if (!context) return SIGN_IN;
  try {
    const saved = await createPostgresOutfitCalendarRepository(runPostgresTransaction, context).addPiece(day, garmentId);
    revalidatePath("/calendar");
    return { ok: true, day: saved };
  } catch (error) {
    if (error instanceof RepositoryValidationError) return { ok: false, message: t.pieceNotPlaced };
    console.warn("Calendar update failed:", (error as Error)?.name, (error as Error)?.message);
    return UNAVAILABLE;
  }
}

export async function clearCalendarDay(input: unknown): Promise<CalendarActionResult> {
  const { t, SIGN_IN, UNAVAILABLE } = await texts();
  const day = (input as { day?: unknown } | null)?.day;
  if (!isCalendarDay(day)) return { ok: false, message: t.dayNotFound };
  const context = await memberContext();
  if (!context) return SIGN_IN;
  try {
    await createPostgresOutfitCalendarRepository(runPostgresTransaction, context).clearDay(day);
    revalidatePath("/calendar");
    return { ok: true, day: null };
  } catch (error) {
    console.warn("Calendar clear failed:", (error as Error)?.name, (error as Error)?.message);
    return UNAVAILABLE;
  }
}

// Every day on the member's calendar with its pieces, for the wear line on the closet list. Empty for a
// visitor or when the calendar cannot be read; the list then shows none.
export async function listWornDays(): Promise<readonly { readonly day: string; readonly garmentIds: readonly string[] }[]> {
  const context = await memberContext();
  if (!context) return [];
  try {
    const days = await createPostgresOutfitCalendarRepository(runPostgresTransaction, context).listBetween("2000-01-01", "2100-12-31");
    return days.map((entry) => ({ day: entry.day, garmentIds: entry.garmentIds }));
  } catch (error) {
    console.warn("Worn days could not be read:", (error as Error)?.name, (error as Error)?.message);
    return [];
  }
}
