// Morning, midday and evening from the Central Weather Administration's township forecast series
// (ADR 0112). F-D0047-089 holds the 22 counties themselves: temperature and apparent temperature by
// the hour at first and every three hours later, the chance of rain in three-hour blocks, for about
// three days. Checked against a real answer on 2026-12-10; its parameters are case-sensitive
// (LocationName, ElementName), and its times carry +08:00. Anything missing becomes null.

export type Daypart = "morning" | "midday" | "evening";

export interface DaypartForecast {
  readonly key: Daypart;
  readonly start: number; // ms
  readonly end: number;
  readonly minC: number | null;
  readonly maxC: number | null;
  readonly feelsMinC: number | null;
  readonly feelsMaxC: number | null;
  readonly rainChance: number | null; // the highest three-hour block, 0..100
  // From which chance of rain an umbrella is worth it (see RAIN_FROM_3H).
  readonly rainFrom: number;
}

// Taiwan hours each part covers, its end not included.
export const DAYPART_HOURS: readonly { readonly key: Daypart; readonly from: number; readonly to: number }[] = [
  { key: "morning", from: 6, to: 12 },
  { key: "midday", from: 12, to: 18 },
  { key: "evening", from: 18, to: 24 },
];

// A three-hour block's chance of rain runs lower than the same day's twelve-hour one (Taipei on
// 2026-12-11: 40 against 50), so the umbrella comes sooner than the 50 used there. Our own choice.
export const RAIN_FROM_3H = 40;

export const CWA_HOURLY_URL = "https://opendata.cwa.gov.tw/api/v1/rest/datastore/F-D0047-089";
const TEMPERATURE = "溫度", APPARENT = "體感溫度", RAIN = "3小時降雨機率";

export function hourlyUrl(key: string, place: string): string {
  const url = new URL(CWA_HOURLY_URL);
  url.searchParams.set("Authorization", key);
  url.searchParams.set("format", "JSON");
  url.searchParams.set("LocationName", place);
  url.searchParams.set("ElementName", [TEMPERATURE, APPARENT, RAIN].join(","));
  return url.toString();
}

type Loose = Record<string, unknown>;
const record = (value: unknown): Loose | null => (value && typeof value === "object" && !Array.isArray(value) ? value as Loose : null);
const records = (value: unknown): readonly Loose[] => (Array.isArray(value) ? value.map(record).filter((entry) => entry !== null) : []);
const number = (value: unknown): number | null => {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
};

interface Reading { readonly at: number; readonly value: number }

const HOUR = 3_600_000, DAY = 24 * HOUR, TAIWAN = 8 * HOUR;

// Every part of the day `place` has a temperature for, in order; empty when the answer holds none.
export function readDayparts(body: unknown, place: string): readonly DaypartForecast[] {
  const location = records(record(record(body)?.records)?.Locations)
    .flatMap((group) => records(group.Location))
    .find((entry) => entry.LocationName === place);
  const elements = records(location?.WeatherElement);
  const readings = (name: string, field: string): readonly Reading[] =>
    records(elements.find((entry) => entry.ElementName === name)?.Time).flatMap((time) => {
      const at = Date.parse(String(time.DataTime ?? time.StartTime ?? ""));
      const value = number(records(time.ElementValue)[0]?.[field]);
      return Number.isNaN(at) || value === null ? [] : [{ at, value }];
    });
  const temperature = readings(TEMPERATURE, "Temperature");
  const apparent = readings(APPARENT, "ApparentTemperature");
  const rain = readings(RAIN, "ProbabilityOfPrecipitation");

  const midnights = [...new Set(temperature.map(({ at }) => Math.floor((at + TAIWAN) / DAY) * DAY - TAIWAN))].sort((a, b) => a - b);
  return midnights.flatMap((midnight) => DAYPART_HOURS.flatMap(({ key, from, to }) => {
    const start = midnight + from * HOUR, end = midnight + to * HOUR;
    const within = (list: readonly Reading[]) => list.filter(({ at }) => at >= start && at < end).map(({ value }) => value);
    const air = within(temperature), feels = within(apparent), wet = within(rain);
    if (!air.length) return [];
    return [{
      key, start, end,
      minC: lowest(air), maxC: highest(air),
      feelsMinC: lowest(feels), feelsMaxC: highest(feels),
      rainChance: highest(wet), rainFrom: RAIN_FROM_3H,
    }];
  }));
}

const lowest = (values: readonly number[]) => (values.length ? Math.min(...values) : null);
const highest = (values: readonly number[]) => (values.length ? Math.max(...values) : null);
