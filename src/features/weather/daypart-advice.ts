import type { Forecast } from "./forecast";
import { DAYPART_HOURS, type Daypart } from "./hourly-forecast";
import { RAIN_FROM_12H } from "./pick-day";

// What the advice reads, from a 12-hour period or from one part of the day by the hour.
interface AdviceInput {
  readonly minC: number | null;
  readonly maxC: number | null;
  readonly rainChance: number | null;
  readonly feelsMinC?: number | null;
  readonly feelsMaxC?: number | null;
  readonly rainFrom?: number;
}
export interface DaypartRow { readonly key: Daypart; readonly at: number; readonly hourly: boolean; readonly period: AdviceInput | null }

// The next morning, midday and evening: by the hour when all three are there (ADR 0112), a part staying
// until it is over; else from the 12-hour periods around 08:00, 13:00 and 19:00 (ADR 0107).
export function upcomingDayparts(forecast: Forecast, now: number): readonly DaypartRow[] {
  const hourly = DAYPART_HOURS.flatMap(({ key }) => forecast.dayparts?.find((part) => part.key === key && part.end > now) ?? []);
  if (hourly.length === DAYPART_HOURS.length) {
    return hourly.map((part) => ({ key: part.key, at: part.start, hourly: true, period: part })).sort((a, b) => a.at - b.at);
  }
  const day = new Date(now + 8 * 3600_000).toISOString().slice(0, 10);
  return ([{ key: "morning", hour: 8 }, { key: "midday", hour: 13 }, { key: "evening", hour: 19 }] as const).map(({ key, hour }) => {
    let at = Date.parse(`${day}T${String(hour).padStart(2, "0")}:00:00+08:00`);
    if (at < now) at += 86400_000;
    const period = forecast.periods.find((p) => {
      const start = Date.parse(p.start.replace(" ", "T") + "+08:00"), end = Date.parse(p.end.replace(" ", "T") + "+08:00");
      return start <= at && at < end;
    }) ?? null;
    return { key, at, hourly: false, period };
  }).sort((a, b) => a.at - b.at);
}

// Rules use the actual range, never invented temperatures or AI calls. Where the apparent temperature is
// known, layers follow the colder of the two and hot-weather clothes the warmer; the swing is the air's.
export function detailedDressAdvice(period: AdviceInput, locale: "zh-TW" | "en") {
  const low = period.minC ?? period.maxC, high = period.maxC ?? period.minC;
  if (low === null || high === null) return null;
  const cold = Math.min(low, period.feelsMinC ?? low), hot = Math.max(high, period.feelsMaxC ?? high);
  const zh = locale === "zh-TW";
  const clothes = cold < 12 ? (zh ? "保暖內搭、針織上衣與厚外套，搭長褲。" : "Thermal base, knit top and a warm coat with long trousers.")
    : cold < 17 ? (zh ? "長袖上衣搭針織衫或外套，下身選長褲。" : "A long-sleeve top with knitwear or a jacket, plus long trousers.")
    : cold < 22 ? (zh ? "長袖或棉質上衣搭薄外套，下身選長褲；暖時可脫外層。" : "A cotton or long-sleeve top, light jacket and long trousers; remove the outer layer when warm.")
    : hot >= 30 ? (zh ? "選透氣排汗短袖，搭輕薄長褲或短褲；戶外加薄防曬外層。" : "A breathable short-sleeve top with light trousers or shorts; add a light sun layer outdoors.")
    : (zh ? "透氣棉質短袖搭輕薄長褲或裙裝；冷氣房可備薄罩衫。" : "A breathable cotton tee with light trousers or a skirt; carry a light layer for air conditioning.");
  const extras = [
    high - low >= 8 ? (zh ? "溫差較大，外層選容易穿脫的款式。" : "A wide temperature range: choose layers that are easy to remove.") : null,
    period.rainChance !== null && period.rainChance >= (period.rainFrom ?? RAIN_FROM_12H) ? (zh ? "帶摺傘，鞋款選防潑水材質。" : "Bring an umbrella and water-resistant footwear.") : null,
  ].filter(Boolean);
  return [clothes, ...extras].join(zh ? "" : " ");
}

export interface DaypartGroup {
  readonly parts: readonly { readonly key: Daypart; readonly at: number }[];
  readonly hourly: boolean;
  readonly hasForecast: boolean;
  readonly advice: string | null;
  readonly minC: number | null;
  readonly maxC: number | null;
  readonly feelsMinC: number | null;
  readonly feelsMaxC: number | null;
  readonly rainChance: number | null;
}

const among = (pick: (...values: number[]) => number, ...values: (number | null)[]) => {
  const known = values.filter((value) => value !== null);
  return known.length ? pick(...known) : null;
};

// Neighbouring parts of the day with the same advice share one row (owner, 2026-12-10), its ranges
// covering them all and its rain the highest of them.
export function groupDayparts(rows: readonly DaypartRow[], locale: "zh-TW" | "en"): readonly DaypartGroup[] {
  const groups: DaypartGroup[] = [];
  for (const { key, at, hourly, period } of rows) {
    const next: DaypartGroup = {
      parts: [{ key, at }], hourly, hasForecast: period !== null, advice: period && detailedDressAdvice(period, locale),
      minC: period?.minC ?? null, maxC: period?.maxC ?? null,
      feelsMinC: period?.feelsMinC ?? null, feelsMaxC: period?.feelsMaxC ?? null, rainChance: period?.rainChance ?? null,
    };
    const last = groups.at(-1);
    if (!last || last.hasForecast !== next.hasForecast || last.advice !== next.advice) { groups.push(next); continue; }
    groups[groups.length - 1] = {
      ...last, parts: [...last.parts, ...next.parts],
      minC: among(Math.min, last.minC, next.minC), maxC: among(Math.max, last.maxC, next.maxC),
      feelsMinC: among(Math.min, last.feelsMinC, next.feelsMinC), feelsMaxC: among(Math.max, last.feelsMaxC, next.feelsMaxC),
      rainChance: among(Math.max, last.rainChance, next.rainChance),
    };
  }
  return groups;
}
