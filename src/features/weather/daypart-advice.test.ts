import {describe,it,expect} from "vitest";
import {upcomingDayparts,detailedDressAdvice} from "./daypart-advice";
import type {ForecastPeriod} from "./forecast";
const period:ForecastPeriod={start:"2026-11-27 06:00:00",end:"2026-11-27 18:00:00",sky:null,skyCode:null,minC:20,maxC:29,rainChance:70,feel:null};
describe("daypart clothing advice",()=>{
 it("maps actual shared intervals without making up hourly ranges",()=>{const rows=upcomingDayparts({place:"臺北市",periods:[period]},Date.parse("2026-11-27T07:00:00+08:00"));expect(rows[0].key).toBe("morning");expect(rows[0].period).toBe(period);expect(rows[1].period).toBe(period);expect(rows[2].period).toBeNull();});
 it("orders upcoming slots across midnight in Taiwan time",()=>{const rows=upcomingDayparts({place:"臺北市",periods:[]},Date.parse("2026-11-27T16:00:00+08:00"));expect(rows.map(r=>r.key)).toEqual(["evening","morning","midday"]);expect(new Date(rows[1].at+8*3600_000).toISOString().slice(0,10)).toBe("2026-11-28");});
 it("gives layers, bottoms, temperature-range and rain guidance",()=>{const text=detailedDressAdvice(period,"zh-TW");expect(text).toContain("薄外套");expect(text).toContain("長褲");expect(text).toContain("溫差");expect(text).toContain("摺傘");expect(detailedDressAdvice({...period,minC:null,maxC:null},"en")).toBeNull();});
});
