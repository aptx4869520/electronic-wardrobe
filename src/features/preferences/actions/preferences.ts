"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { isPriceCurrency } from "@/features/preferences/money";
import { createPostgresMemberPreferences } from "@/features/preferences/server/member-preferences";
import { createPostgresOutfitPreferences } from "@/features/preferences/server/outfit-preferences-repository";
import { isWeatherPlace } from "@/features/weather/places";
import { getMessages } from "@/i18n/server";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

export type PreferenceResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

async function preferences() {
  const session = await getPersonalWorkspaceSession();
  return session.kind === "authenticated"
    ? createPostgresMemberPreferences(runPostgresTransaction, session.context.workspaceId)
    : null;
}

// The currency the member's prices are written and shown in. Prices already written are not converted.
export async function setCurrency(currency: unknown): Promise<PreferenceResult> {
  const t = (await getMessages()).people.preferenceActions;
  if (!isPriceCurrency(currency)) return { ok: false, message: t.currencyNotShown };
  const repository = await preferences();
  if (!repository) return { ok: false, message: t.signInCurrency };
  try {
    await repository.setCurrency(currency);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch {
    return { ok: false, message: t.saveUnavailable };
  }
}

// The place the day's weather is for; null for where the member is (their browser's location).
export async function setWeatherPlace(place: unknown): Promise<PreferenceResult> {
  const t = (await getMessages()).people.preferenceActions;
  if (place !== null && !isWeatherPlace(place)) return { ok: false, message: t.notOnList };
  const repository = await preferences();
  if (!repository) return { ok: false, message: t.signInPlace };
  try {
    await repository.setWeatherPlace(place);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch {
    return { ok: false, message: t.saveUnavailable };
  }
}

// Settings → Outfit preferences (owner, 2026-11-23): saved together, all fields at once.
export async function saveOutfitPreferences(input: unknown): Promise<PreferenceResult> {
  const t = (await getMessages()).people.preferenceActions;
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, message: t.signInPreferences };
  try {
    await createPostgresOutfitPreferences(runPostgresTransaction, session.context.workspaceId).save(input);
    return { ok: true };
  } catch {
    return { ok: false, message: t.saveUnavailable };
  }
}
