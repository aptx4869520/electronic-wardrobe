"use client";
import {useEffect,useId,useRef,useState} from "react";
import type {Forecast} from "../forecast";
import {groupDayparts,upcomingDayparts,type DaypartGroup} from "../daypart-advice";
import {DaypartIcon,HangerIcon} from "./weather-icons";
import {useLocale} from "@/i18n/client";
import styles from "./weather-chip.module.css";
export function WeatherAdvice({forecast}:{readonly forecast:Forecast}) {
 const locale=useLocale(),zh=locale==="zh-TW",id=useId(),button=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 const [open,setOpen]=useState(false);const [at,setAt]=useState<number|null>(null);const rows=at===null?[]:groupDayparts(upcomingDayparts(forecast,at),locale);
 const title=zh?"早・中・晚穿衣建議":"Morning, midday and evening clothing advice";
 function cancel(){if(timer.current)clearTimeout(timer.current);}
 function show(){cancel();setAt(Date.now());const box=panel.current,anchor=button.current;if(!box||!anchor)return;const r=anchor.getBoundingClientRect(),width=Math.min(360,innerWidth-32),top=r.bottom+8;
  box.style.width=`${width}px`;box.style.left=`${Math.max(16,Math.min(r.left,innerWidth-width-16))}px`;box.style.top=`${top}px`;box.style.maxHeight=`${Math.max(120,innerHeight-top-16)}px`;if(!box.matches(":popover-open"))box.showPopover();
 }
 function hideSoon(){cancel();timer.current=setTimeout(()=>panel.current?.hidePopover(),140);}
 // "今晚・明早": each part by its day, today or tomorrow in Taiwan.
 const day=(ms:number)=>new Date(ms+8*3600_000).toISOString().slice(0,10);
 const names={morning:zh?["今早","明早"]:["This morning","Tomorrow morning"],midday:zh?["今天中午","明天中午"]:["Midday today","Midday tomorrow"],evening:zh?["今晚","明晚"]:["This evening","Tomorrow evening"]};
 const when=(parts:DaypartGroup["parts"])=>parts.map(part=>names[part.key][at!==null&&day(part.at)!==day(at)?1:0]).join(zh?"・":", ");
 const range=(low:number|null,high:number|null)=>low===null||high===null?null:low===high?`${low}°C`:`${low}–${high}°C`;
 const gap=zh?"　":" ";
 return <div className={styles.adviceRow}>
  <button ref={button} type="button" className={styles.adviceTrigger} aria-label={title} title={title} aria-expanded={open} aria-controls={id} onPointerEnter={event=>{if(event.pointerType==="mouse")show();}} onPointerLeave={event=>{if(event.pointerType==="mouse")hideSoon();}} onFocus={()=>{if(document.documentElement.dataset.revealInput==="keyboard")show();}} onBlur={hideSoon} onClick={()=>{if(panel.current?.matches(":popover-open"))panel.current.hidePopover();else show();}}><HangerIcon/></button>
  <div ref={panel} id={id} popover="auto" role="region" aria-label={title} className={styles.advicePanel} onToggle={event=>setOpen(event.newState==="open")} onMouseEnter={cancel} onMouseLeave={hideSoon}>
   <ol>{rows.map(row=>{const air=range(row.minC,row.maxC),feels=range(row.feelsMinC,row.feelsMaxC);return <li key={row.parts[0].key}>
    <DaypartIcon part={row.parts[0].key}/>
    <header>{when(row.parts)}{air?<span>{gap}{air}</span>:null}</header>
    <h3>{row.hasForecast?row.advice?.wear??(zh?"溫度資料不足，暫不提供建議":"Temperature data unavailable"):(zh?"此時段尚無預報":"No forecast for this period yet")}</h3>
    {row.advice?<p>{row.advice.tip}</p>:null}
    {feels||row.rainChance!==null?<p className={styles.adviceNumbers}>{feels?<span>{zh?"體感":"Feels"}{gap}{feels}</span>:null}{feels&&row.rainChance!==null?(zh?"｜":" | "):null}{row.rainChance!==null?<span data-rain={row.advice?.umbrella||undefined}>{zh?"雨":"Rain"}{gap}{row.rainChance}%</span>:null}</p>:null}
   </li>;})}</ol>
  </div>
 </div>;
}
