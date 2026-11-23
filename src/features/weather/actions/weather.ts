"use server";

import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresMemberPreferences } from "@/features/preferences/server/member-preferences";
import { currentPeriods, forecastUrl, readForecast, type Forecast } from "@/features/weather/forecast";
import { nearestWeatherPlace, weatherPlaceOf } from "@/features/weather/places";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// The day's weather for Compose (ADR 0100): the place the member chose in Settings, or the nearest
// county to where their browser says they are. Free; the forecast is kept for 30 minutes.

export type WeatherResult =
  | { readonly status: "ready"; readonly forecast: Forecast; readonly english: string; readonly chosen: boolean }
  // Asked for where they are but gave no location (or the browser has none).
  | { readonly status: "needs-location" }
  // Farther than any county the CWA forecasts for.
  | { readonly status: "outside" }
  // No CWA key on this deployment, or the CWA did not answer.
  | { readonly status: "unavailable" };

const FORECAST_SECONDS = 30 * 60;

export async function todayWeather(location?: unknown): Promise<WeatherResult> {
  const key = process.env.CWA_API_KEY?.trim();
  if (!key) return { status: "unavailable" };

  const session = await getPersonalWorkspaceSession();
  const chosen = session.kind === "authenticated"
    ? await createPostgresMemberPreferences(runPostgresTransaction, session.context.workspaceId).read()
      .then((preferences) => weatherPlaceOf(preferences.weatherPlace))
      .catch(() => null)
    : null;

  let place = chosen;
  if (!place) {
    const { lat, lon } = (location ?? {}) as { lat?: unknown; lon?: unknown };
    if (typeof lat !== "number" || typeof lon !== "number" || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      return { status: "needs-location" };
    }
    place = nearestWeatherPlace(lat, lon);
    if (!place) return { status: "outside" };
  }

  try {
    // A kept answer can be served stale while it refreshes, so periods already over are dropped; when
    // none is left, the forecast is asked for again without the cache.
    let forecast = await readCurrent(key, place.name, { next: { revalidate: FORECAST_SECONDS } });
    if (forecast === "stale") forecast = await readCurrent(key, place.name, { cache: "no-store" });
    return forecast && forecast !== "stale" ? { status: "ready", forecast, english: place.english, chosen: chosen !== null } : { status: "unavailable" };
  } catch (error) {
    console.warn("Weather could not be read:", (error as Error)?.name);
    return { status: "unavailable" };
  }
}

async function readCurrent(key: string, place: string, init: RequestInit & { next?: { revalidate: number } }): Promise<Forecast | "stale" | null> {
  const response = await fetch(forecastUrl(key, place), init);
  if (!response.ok) {
    console.warn("Weather answer was not OK:", response.status);
    return null;
  }
  const forecast = readForecast(await response.json(), place);
  if (!forecast) return null;
  const periods = currentPeriods(forecast.periods, Date.now());
  return periods.length ? { ...forecast, periods } : "stale";
}
