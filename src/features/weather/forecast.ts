// The day's weather (ADR 0100) from the Central Weather Administration's 36-hour county forecast,
// F-C0032-001: three 12-hour periods per county, each with the sky (Wx), the chance of rain (PoP, %),
// the lowest and highest temperatures (MinT, MaxT, °C) and how it feels (CI).
//
// The request (path, the key as the `Authorization` query parameter, locationName, elementName) is from
// the CWA's own OpenAPI document. Its responses carry no schema; the reading below follows a real
// answer (checked 2026-11-23) and stays defensive: anything missing becomes null rather than failing.

import type { DaypartForecast } from "./hourly-forecast";

export interface ForecastPeriod {
  readonly start: string; // "2026-11-23 18:00:00", Taiwan time
  readonly end: string;
  readonly sky: string | null; // "多雲時陰"
  readonly skyCode: number | null; // the CWA's number for it, e.g. 2 for 晴時多雲
  readonly rainChance: number | null; // 0..100
  readonly minC: number | null;
  readonly maxC: number | null;
  readonly feel: string | null; // "稍有寒意"
}

export interface Forecast {
  readonly place: string;
  readonly periods: readonly ForecastPeriod[];
  // The parts of the day from the hourly forecast (ADR 0112); absent when it could not be read.
  readonly dayparts?: readonly DaypartForecast[];
}

export const CWA_FORECAST_URL = "https://opendata.cwa.gov.tw/api/v1/rest/datastore/F-C0032-001";

export function forecastUrl(key: string, place: string): string {
  const url = new URL(CWA_FORECAST_URL);
  url.searchParams.set("Authorization", key);
  url.searchParams.set("format", "JSON");
  url.searchParams.set("locationName", place);
  return url.toString();
}

type Loose = Record<string, unknown>;
const record = (value: unknown): Loose | null => (value && typeof value === "object" && !Array.isArray(value) ? value as Loose : null);
const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
const number = (value: unknown): number | null => {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
};

// The forecast for `place` in a CWA answer, or null when it holds none.
export function readForecast(body: unknown, place: string): Forecast | null {
  const records = record(record(body)?.records);
  const location = list(records?.location).map(record).find((entry) => entry?.locationName === place);
  if (!location) return null;
  const elements = new Map<string, readonly unknown[]>();
  for (const element of list(location.weatherElement).map(record)) {
    const name = text(element?.elementName);
    if (name) elements.set(name, list(element?.time));
  }
  const times = elements.get("Wx") ?? elements.get("MinT") ?? [];
  const periods = times.map((_, index) => {
    const at = (name: string) => record(elements.get(name)?.[index]);
    const parameter = (name: string) => record(at(name)?.parameter);
    const first = record(times[index]);
    return {
      start: text(first?.startTime) ?? "",
      end: text(first?.endTime) ?? "",
      sky: text(parameter("Wx")?.parameterName),
      skyCode: number(parameter("Wx")?.parameterValue),
      rainChance: number(parameter("PoP")?.parameterName),
      minC: number(parameter("MinT")?.parameterName),
      maxC: number(parameter("MaxT")?.parameterName),
      feel: text(parameter("CI")?.parameterName),
    };
  }).filter((period) => period.start);
  return periods.length ? { place, periods } : null;
}

// The periods not yet over at `now` (ms), the CWA's times being Taiwan time.
export function currentPeriods(periods: readonly ForecastPeriod[], now: number): readonly ForecastPeriod[] {
  return periods.filter((period) => {
    const end = Date.parse(`${period.end.replace(" ", "T")}+08:00`);
    return Number.isNaN(end) || end > now;
  });
}

export type SkyKind = "sun" | "partly" | "cloud" | "rain" | "storm";

// Which picture the sky gets, from the CWA's weather number (1 clear; 2–3 sun and cloud; 4–7 cloud;
// thunder in 15–18, 21–22 and 33–41; fog 24–28 reads as cloud; the rest is rain). Without a number,
// the chance of rain decides.
export function skyKind(code: number | null, rainChance: number | null): SkyKind {
  if (code === null) return rainChance !== null && rainChance >= 50 ? "rain" : "partly";
  if (code === 1) return "sun";
  if (code <= 3) return "partly";
  if (code <= 7 || (code >= 24 && code <= 28)) return "cloud";
  if ((code >= 15 && code <= 18) || code === 21 || code === 22 || (code >= 33 && code <= 41)) return "storm";
  return "rain";
}

// A word on what to wear, from the day's range and rain (free, worked out here, no model), in the
// page's language (the English words by default).
export interface HintWords {
  readonly warmCoat: string; readonly jacket: string; readonly lightLayer: string; readonly airy: string;
  readonly shortSleeves: string; readonly swings: string; readonly umbrella: string;
}
const ENGLISH_HINT: HintWords = {
  warmCoat: "A warm coat", jacket: "A jacket", lightLayer: "A light layer", airy: "Light and airy",
  shortSleeves: "Short sleeves", swings: ", it swings through the day", umbrella: " · take an umbrella",
};

export function dressHint(period: Pick<ForecastPeriod, "minC" | "maxC" | "rainChance">, words: HintWords = ENGLISH_HINT): string | null {
  const { minC, maxC, rainChance } = period;
  if (minC === null && maxC === null) return null;
  const low = minC ?? maxC ?? 0;
  const high = maxC ?? minC ?? 0;
  const layers = low < 12 ? words.warmCoat : low < 17 ? words.jacket : low < 22 ? words.lightLayer : high >= 30 ? words.airy : words.shortSleeves;
  const wide = high - low >= 8 ? words.swings : "";
  const rain = rainChance !== null && rainChance >= 50 ? words.umbrella : "";
  return `${layers}${wide}${rain}`;
}
