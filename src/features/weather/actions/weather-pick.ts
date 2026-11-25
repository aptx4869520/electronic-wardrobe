"use server";

import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresOutfitCalendarRepository } from "@/features/calendar/repositories/postgres-outfit-calendar-repository";
import { wearByPiece, type PieceWear } from "@/features/garments/piece-wear";
import { COMMUTES, LAYERINGS, NO_PREFERENCES, SENSITIVITIES, type OutfitPreferences } from "@/features/preferences/outfit-preferences";
import { createPostgresOutfitPreferences } from "@/features/preferences/server/outfit-preferences-repository";
import { todayWeather } from "@/features/weather/actions/weather";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { randomUUID } from "node:crypto";
import { createPostgresPointsAccount, createPostgresPointsReader } from "@/features/credits/credit-ledger";
import { memberTier } from "@/features/credits/member-room";
import { AI_PICKS_FREE_A_DAY, POINT_COST } from "@/features/credits/pricing";
import { limitsFor } from "@/features/try-on/services/try-on-service";
import { askForLooks, type AiLook, type AiPiece } from "@/features/weather/server/ai-outfit-pick";
import { OCCASIONS, type Occasion } from "@/features/weather/outfit-pick";
import { getLocale } from "@/i18n/server";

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
      // The AI pick today (ADR 0103): free picks left and what the next one costs; null when it cannot
      // be offered (its table not there yet, or the account could not be read).
      readonly ai: AiAllowance | null;
    }
  | { readonly status: "signed-out" }
  | { readonly status: "needs-location" }
  | { readonly status: "outside" }
  | { readonly status: "unavailable" };

export interface AiAllowance {
  readonly freeLeft: number;
  readonly cost: number;
  readonly balance: number | null;
}

const RECENT_DAYS = 3;

// Free AI picks left today and the next one's cost. An account the owner lets use things freely pays
// nothing and is never out of picks.
async function aiAllowance(workspaceId: string, today: string, unlimited: boolean): Promise<AiAllowance> {
  const [tier, used] = await runPostgresTransaction(async (transaction) => {
    const counted = await transaction.query<{ n: number }>(
      "select count(*)::int as n from public.ai_outfit_picks where workspace_id = $1 and day = $2",
      [workspaceId, today],
    );
    return [await memberTier(transaction, workspaceId), Number(counted.rows[0]?.n ?? 0)] as const;
  });
  if (unlimited) return { freeLeft: Number.MAX_SAFE_INTEGER, cost: 0, balance: null };
  const freeLeft = Math.max(0, AI_PICKS_FREE_A_DAY[tier] - used);
  const balance = (await createPostgresPointsReader(runPostgresTransaction, workspaceId).balance()).total;
  return { freeLeft, cost: freeLeft > 0 ? 0 : POINT_COST.aiPick, balance };
}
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
  const ai = await aiAllowance(session.context.workspaceId, today, !limitsFor(session.viewer).charge).catch(() => null);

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
    ai,
  };
}

export type AiPickResult =
  | { readonly status: "ready"; readonly looks: readonly AiLook[]; readonly ai: AiAllowance; readonly kept: boolean }
  | { readonly status: "points-short"; readonly cost: number; readonly balance: number }
  | { readonly status: "failed" }
  | { readonly status: "signed-out" | "needs-location" | "outside" | "unavailable" };

// Claude's three looks for today (ADR 0103). Today's pick for the same occasion is shown again unless
// `again` asks for a new one; a new one is free while free picks are left, else costs points, paid only
// once Claude has given at least one whole look.
export async function aiOutfitPick(input: unknown): Promise<AiPickResult> {
  const raw = (input ?? {}) as Record<string, unknown>;
  const occasion = (OCCASIONS as readonly string[]).includes(raw.occasion as string) ? raw.occasion as Occasion : "everyday";
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { status: "signed-out" };
  const context = await weatherPickContext(raw.location);
  if (context.status !== "ready") return context;
  const workspaceId = session.context.workspaceId;
  const unlimited = !limitsFor(session.viewer).charge;
  try {
    if (raw.again !== true) {
      const kept = await runPostgresTransaction((transaction) => transaction.query<{ looks: AiLook[] }>(
        "select looks from public.ai_outfit_picks where workspace_id = $1 and day = $2 and occasion = $3 order by created_at desc limit 1",
        [workspaceId, context.today, occasion],
      ));
      if (kept.rows[0]) return { status: "ready", looks: kept.rows[0].looks, ai: await aiAllowance(workspaceId, context.today, unlimited), kept: true };
    }
    const allowance = await aiAllowance(workspaceId, context.today, unlimited);
    if (allowance.cost > 0 && (allowance.balance ?? 0) < allowance.cost) {
      return { status: "points-short", cost: allowance.cost, balance: allowance.balance ?? 0 };
    }
    const pieces = await runPostgresTransaction((transaction) => transaction.query<AiPiece>(
      `select id, name, category, subcategory, color, material, season, coalesce(styles, '{}') as styles
         from public.garments where workspace_id = $1 and archived_at is null order by created_at desc`,
      [workspaceId],
    ));
    const locale = await getLocale();
    const looks = await askForLooks({
      pieces: pieces.rows,
      day: context.day,
      preferences: context.preferences,
      occasion,
      recentlyWorn: context.recentlyWorn,
      language: locale === "zh-TW" ? "zh-TW" : "en",
    });
    if (!looks.length) return { status: "failed" };
    const id = `aipick_${randomUUID()}`;
    if (allowance.cost > 0) {
      const spent = await createPostgresPointsAccount(runPostgresTransaction, workspaceId).spend(allowance.cost, `ai-pick:${id}`);
      if (!spent.ok) return { status: "points-short", cost: allowance.cost, balance: spent.balance };
    }
    await runPostgresTransaction((transaction) => transaction.query(
      "insert into public.ai_outfit_picks (id, workspace_id, day, occasion, cost, looks) values ($1, $2, $3, $4, $5, $6::jsonb)",
      [id, workspaceId, context.today, occasion, allowance.cost, JSON.stringify(looks)],
    ));
    return { status: "ready", looks, ai: await aiAllowance(workspaceId, context.today, unlimited), kept: false };
  } catch (error) {
    console.warn("AI outfit pick failed:", (error as Error)?.name, (error as Error)?.message);
    return { status: "failed" };
  }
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
