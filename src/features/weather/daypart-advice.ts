import type { Forecast, ForecastPeriod } from "./forecast";
export type Daypart = "morning" | "midday" | "evening";
export function upcomingDayparts(forecast:Forecast, now:number) {
 const day=new Date(now+8*3600_000).toISOString().slice(0,10);
 return ([{key:"morning",hour:8},{key:"midday",hour:13},{key:"evening",hour:19}] as const).map(({key,hour})=>{
  let at=Date.parse(`${day}T${String(hour).padStart(2,"0")}:00:00+08:00`);if(at<now)at+=86400_000;
  const period=forecast.periods.find(p=>{const start=Date.parse(p.start.replace(" ","T")+"+08:00"),end=Date.parse(p.end.replace(" ","T")+"+08:00");return start<=at&&at<end;})??null;
  return {key,at,period};
 }).sort((a,b)=>a.at-b.at);
}
// Rules use the actual interval range, never invented hourly temperatures or AI calls.
export function detailedDressAdvice(period:ForecastPeriod, locale:"zh-TW"|"en") {
 const low=period.minC??period.maxC,high=period.maxC??period.minC;
 if(low===null||high===null)return null;
 const zh=locale==="zh-TW";
 const clothes=low<12?(zh?"保暖內搭、針織上衣與厚外套，搭長褲。":"Thermal base, knit top and a warm coat with long trousers.")
 :low<17?(zh?"長袖上衣搭針織衫或外套，下身選長褲。":"A long-sleeve top with knitwear or a jacket, plus long trousers.")
 :low<22?(zh?"長袖或棉質上衣搭薄外套，下身選長褲；暖時可脫外層。":"A cotton or long-sleeve top, light jacket and long trousers; remove the outer layer when warm.")
 :high>=30?(zh?"選透氣排汗短袖，搭輕薄長褲或短褲；戶外加薄防曬外層。":"A breathable short-sleeve top with light trousers or shorts; add a light sun layer outdoors.")
 :(zh?"透氣棉質短袖搭輕薄長褲或裙裝；冷氣房可備薄罩衫。":"A breathable cotton tee with light trousers or a skirt; carry a light layer for air conditioning.");
 const extras=[high-low>=8?(zh?"溫差較大，外層選容易穿脫的款式。":"A wide temperature range: choose layers that are easy to remove."):null,
 period.rainChance!==null&&period.rainChance>=50?(zh?"帶摺傘，鞋款選防潑水材質。":"Bring an umbrella and water-resistant footwear."):null].filter(Boolean);
 return [clothes,...extras].join(" ");
}

export interface DaypartGroup { readonly parts: readonly { readonly key: Daypart; readonly at: number }[]; readonly hasForecast: boolean; readonly advice: string | null; readonly minC: number | null; readonly maxC: number | null }
// Neighbouring parts of the day with the same advice share one row (owner, 2026-12-10), its range
// covering them all.
export function groupDayparts(rows: ReturnType<typeof upcomingDayparts>, locale: "zh-TW" | "en"): readonly DaypartGroup[] {
 const groups: DaypartGroup[] = [];
 for (const { key, at, period } of rows) {
  const next: DaypartGroup = { parts: [{ key, at }], hasForecast: period !== null, advice: period && detailedDressAdvice(period, locale), minC: period?.minC ?? null, maxC: period?.maxC ?? null };
  const last = groups.at(-1);
  if (!last || last.hasForecast !== next.hasForecast || last.advice !== next.advice) { groups.push(next); continue; }
  const lows = [last.minC, next.minC].filter((value) => value !== null), highs = [last.maxC, next.maxC].filter((value) => value !== null);
  groups[groups.length - 1] = { ...last, parts: [...last.parts, ...next.parts], minC: lows.length ? Math.min(...lows) : null, maxC: highs.length ? Math.max(...highs) : null };
 }
 return groups;
}
