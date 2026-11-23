"use server";

import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresOutfitCalendarRepository } from "@/features/calendar/repositories/postgres-outfit-calendar-repository";
import { wearByPiece, type PieceWear } from "@/features/garments/piece-wear";
import { COMMUTES, LAYERINGS, NO_PREFERENCES, SENSITIVITIES, type OutfitPreferences } from "@/features/preferences/outfit-preferences";
import { createPostgresOutfitPreferences } from "@/features/preferences/server/outfit-preferences-repository";
import { todayWeather } from "@/features/weather/actions/weather";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// What the free weather outfit needs from the server (owner, 2026-11-23): the day's range and rain,
// the member's answers, and what they wore. The pick itself runs on the page from the closet Compose
// already holds, so changing the occasion or asking for three more needs no trip back.

export type PickContext =
  | {
      readonly status: "ready";
      readonly day: { readonly minC: number; readonly maxC: number; readonly rainChance: number | null };
      readonly place: string;
      readonly english: string;
      readonly preferences: OutfitPreferences;
      // Not one of the three first questions answered yet.
      readonly firstTime: boolean;
      readonly today: string;
      readonly recentlyWorn: readonly string[];
      readonly wear: readonly (readonly [string, PieceWear])[];
    }
  | { readonly status: "signed-out" }
  | { readonly status: "needs-location" }
  | { readonly status: "outside" }
  | { readonly status: "unavailable" };

const RECENT_DAYS = 3;
const HISTORY_DAYS = 180;

function taipeiDay(offsetDays = 0): string {
  const at = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export async function weatherPickContext(location?: unknown): Promise<PickContext> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { status: "signed-out" };

  const weather = await todayWeather(location);
  if (weather.status !== "ready") return { status: weather.status };
  const now = weather.forecast.periods[0];
  if (now.minC === null && now.maxC === null) return { status: "unavailable" };
  const day = { minC: now.minC ?? now.maxC ?? 20, maxC: now.maxC ?? now.minC ?? 20, rainChance: now.rainChance };

  const today = taipeiDay();
  const [preferences, days] = await Promise.all([
    createPostgresOutfitPreferences(runPostgresTransaction, session.context.workspaceId).read().catch(() => NO_PREFERENCES),
    createPostgresOutfitCalendarRepository(runPostgresTransaction, session.context)
      .listBetween(taipeiDay(-HISTORY_DAYS), today)
      .catch(() => []),
  ]);
  // Today counts as recent too: what is already on today's calendar was put on this morning.
  const since = taipeiDay(-RECENT_DAYS);
  const recentlyWorn = [...new Set(days.filter((entry) => entry.day >= since && entry.day <= today).flatMap((entry) => entry.garmentIds))];
  const wear = [...wearByPiece(days, today)];

  return {
    status: "ready",
    day,
    place: weather.forecast.place,
    english: weather.english,
    preferences,
    firstTime: preferences.sensitivity === null && preferences.commute === null && preferences.layering === null,
    today,
    recentlyWorn,
    wear,
  };
}

// The three first questions, saved without touching the member's other preferences.
export async function saveOutfitAnswers(input: unknown): Promise<{ readonly ok: boolean }> {
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false };
  const raw = (input ?? {}) as Record<string, unknown>;
  const pick = <T extends string>(list: readonly T[], value: unknown): T | null =>
    typeof value === "string" && (list as readonly string[]).includes(value) ? (value as T) : null;
  try {
    const repository = createPostgresOutfitPreferences(runPostgresTransaction, session.context.workspaceId);
    const current = await repository.read();
    await repository.save({
      ...current,
      sensitivity: pick(SENSITIVITIES, raw.sensitivity) ?? current.sensitivity,
      commute: pick(COMMUTES, raw.commute) ?? current.commute,
      layering: pick(LAYERINGS, raw.layering) ?? current.layering,
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
