"use server";

import { headers } from "next/headers";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresMemberPreferences } from "@/features/preferences/server/member-preferences";
import { currentPeriods, forecastUrl, readForecast, type Forecast } from "@/features/weather/forecast";
import { hourlyUrl, readDayparts, type DaypartForecast } from "@/features/weather/hourly-forecast";
import { nearestWeatherPlace, weatherPlaceOf } from "@/features/weather/places";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// The day's weather for Compose (ADR 0100): the place the member chose in Settings, else the nearest
// county to where their browser says they are, else to where their connection comes from (Vercel's
// IP location, city-level; owner, 2026-11-26: "automatic" kept asking for a place whenever the browser
// had no location to give). The IP location is used for this answer only and never stored. Free; the
// forecast is kept for 30 minutes.

export type WeatherResult =
  | { readonly status: "ready"; readonly forecast: Forecast; readonly english: string; readonly chosen: boolean }
  // Asked for where they are but gave no location (or the browser has none).
  | { readonly status: "needs-location" }
  // Farther than any county the CWA forecasts for.
  | { readonly status: "outside" }
  // No CWA key on this deployment, or the CWA did not answer.
  | { readonly status: "unavailable" };

const FORECAST_SECONDS = 30 * 60;
// The hourly forecast only refines the clothing advice, so the weather never waits long for it.
const HOURLY_TIMEOUT_MS = 4_000;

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
    const point = pointOf(location) ?? await connectionPoint();
    if (!point) return { status: "needs-location" };
    place = nearestWeatherPlace(point.lat, point.lon);
    if (!place) return { status: "outside" };
  }

  const hourly = readHourly(key, place.name);
  try {
    // A kept answer can be served stale while it refreshes, so periods already over are dropped; when
    // none is left, the forecast is asked for again without the cache.
    let forecast = await readCurrent(key, place.name, { next: { revalidate: FORECAST_SECONDS } });
    if (forecast === "stale") forecast = await readCurrent(key, place.name, { cache: "no-store" });
    if (!forecast || forecast === "stale") return { status: "unavailable" };
    const dayparts = await hourly;
    return { status: "ready", forecast: dayparts.length ? { ...forecast, dayparts } : forecast, english: place.english, chosen: chosen !== null };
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

// Morning, midday and evening by the hour (ADR 0112); empty when it cannot be read, and the advice then
// uses the 12-hour forecast.
async function readHourly(key: string, place: string): Promise<readonly DaypartForecast[]> {
  try {
    const response = await fetch(hourlyUrl(key, place), { next: { revalidate: FORECAST_SECONDS }, signal: AbortSignal.timeout(HOURLY_TIMEOUT_MS) });
    if (response.ok) return readDayparts(await response.json(), place);
    console.warn("Hourly weather answer was not OK:", response.status);
  } catch (error) {
    console.warn("Hourly weather could not be read:", (error as Error)?.name);
  }
  return [];
}

function pointOf(location: unknown): { lat: number; lon: number } | null {
  const { lat, lon } = (location ?? {}) as { lat?: unknown; lon?: unknown };
  return typeof lat === "number" && typeof lon === "number" && Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
}

// Where the request comes from, by Vercel's IP location headers; none locally or off Vercel.
async function connectionPoint(): Promise<{ lat: number; lon: number } | null> {
  const list = await headers();
  const lat = Number.parseFloat(list.get("x-vercel-ip-latitude") ?? "");
  const lon = Number.parseFloat(list.get("x-vercel-ip-longitude") ?? "");
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
}
