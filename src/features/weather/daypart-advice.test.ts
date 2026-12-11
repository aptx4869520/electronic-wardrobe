import {describe,it,expect} from "vitest";
import {groupDayparts,upcomingDayparts,detailedDressAdvice} from "./daypart-advice";
import type {ForecastPeriod} from "./forecast";
const period:ForecastPeriod={start:"2026-11-27 06:00:00",end:"2026-11-27 18:00:00",sky:null,skyCode:null,minC:20,maxC:29,rainChance:70,feel:null};
describe("daypart clothing advice",()=>{
 it("maps actual shared intervals without making up hourly ranges",()=>{const rows=upcomingDayparts({place:"臺北市",periods:[period]},Date.parse("2026-11-27T07:00:00+08:00"));expect(rows[0].key).toBe("morning");expect(rows[0].period).toBe(period);expect(rows[1].period).toBe(period);expect(rows[2].period).toBeNull();});
 it("orders upcoming slots across midnight in Taiwan time",()=>{const rows=upcomingDayparts({place:"臺北市",periods:[]},Date.parse("2026-11-27T16:00:00+08:00"));expect(rows.map(r=>r.key)).toEqual(["evening","morning","midday"]);expect(new Date(rows[1].at+8*3600_000).toISOString().slice(0,10)).toBe("2026-11-28");});
 it("gives layers, bottoms, temperature-range and rain guidance",()=>{const advice=detailedDressAdvice(period,"zh-TW");expect(advice?.wear).toBe("長袖加薄外套，帶傘");expect(advice?.umbrella).toBe(true);expect(advice?.tip).toContain("長褲");expect(advice?.tip).toContain("溫差");expect(advice?.tip).toContain("防潑水");expect(detailedDressAdvice({...period,minC:null,maxC:null},"en")).toBeNull();});
 it("puts the same advice on one row with the whole range",()=>{
  const night:ForecastPeriod={...period,start:"2026-11-27 18:00:00",end:"2026-11-28 06:00:00",minC:20,maxC:22,rainChance:0},day:ForecastPeriod={...period,minC:20,maxC:25,rainChance:0},now=Date.parse("2026-11-27T07:00:00+08:00");
  const same=groupDayparts(upcomingDayparts({place:"臺北市",periods:[day,night]},now),"zh-TW");
  expect(same).toHaveLength(1);expect(same[0]).toMatchObject({minC:20,maxC:25,hasForecast:true});expect(same[0].parts.map(p=>p.key)).toEqual(["morning","midday","evening"]);
  expect(groupDayparts(upcomingDayparts({place:"臺北市",periods:[day,{...night,minC:13,maxC:18}]},now),"zh-TW").map(g=>g.parts.length)).toEqual([2,1]);
  expect(groupDayparts(upcomingDayparts({place:"臺北市",periods:[day]},now),"zh-TW").map(g=>g.hasForecast)).toEqual([true,false]);
 });
});
