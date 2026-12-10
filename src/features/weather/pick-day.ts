import type { Forecast } from "./forecast";

// The day an outfit is picked for (ADR 0112): the air's range as it is shown, how it feels where that
// is known, and the rain.
export interface PickDay {
  readonly minC: number;
  readonly maxC: number;
  readonly rainChance: number | null;
  readonly feelsMinC?: number | null;
  readonly feelsMaxC?: number | null;
  // From which chance of rain the day counts as wet (default RAIN_FROM_12H).
  readonly rainFrom?: number;
}

// The same day as the rules read it.
export interface DressingDay {
  readonly minC: number; // the colder of the air and how it feels
  readonly maxC: number; // the warmer of the two
  readonly swingC: number; // the air's own range
  readonly rainChance: number | null;
  readonly wet: boolean;
}

export const RAIN_FROM_12H = 50;

export function dressingDay(day: PickDay): DressingDay {
  return {
    minC: Math.min(day.minC, day.feelsMinC ?? day.minC),
    maxC: Math.max(day.maxC, day.feelsMaxC ?? day.maxC),
    swingC: day.maxC - day.minC,
    rainChance: day.rainChance,
    wet: day.rainChance !== null && day.rainChance >= (day.rainFrom ?? RAIN_FROM_12H),
  };
}

const TAIWAN = 8 * 3_600_000, DAY = 86_400_000;
const taiwanDay = (at: number) => Math.floor((at + TAIWAN) / DAY);

// What is left of today by the hour; without it (no hourly forecast, or late at night once the CWA has
// moved on to tomorrow) the 12-hour period under way, air temperature only. Null without temperatures.
export function pickDay(forecast: Forecast, now: number): PickDay | null {
  const left = (forecast.dayparts ?? []).filter((part) => part.end > now && taiwanDay(part.start) === taiwanDay(now));
  const among = (pick: (...values: number[]) => number, values: readonly (number | null)[]) => {
    const known = values.filter((value) => value !== null);
    return known.length ? pick(...known) : null;
  };
  const minC = among(Math.min, left.map((part) => part.minC)), maxC = among(Math.max, left.map((part) => part.maxC));
  if (minC !== null && maxC !== null) {
    return {
      minC, maxC,
      rainChance: among(Math.max, left.map((part) => part.rainChance)),
      feelsMinC: among(Math.min, left.map((part) => part.feelsMinC)),
      feelsMaxC: among(Math.max, left.map((part) => part.feelsMaxC)),
      rainFrom: left[0].rainFrom,
    };
  }
  const period = forecast.periods[0];
  const low = period?.minC ?? period?.maxC ?? null, high = period?.maxC ?? period?.minC ?? null;
  return low === null || high === null ? null : { minC: low, maxC: high, rainChance: period.rainChance };
}
