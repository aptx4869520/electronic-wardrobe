"use client";
import {useEffect,useId,useRef,useState} from "react";
import type {Forecast} from "../forecast";
import {groupDayparts,upcomingDayparts,type DaypartGroup} from "../daypart-advice";
import {HangerIcon} from "./weather-icons";
import {useLocale} from "@/i18n/client";
import styles from "./weather-chip.module.css";
export function WeatherAdvice({forecast}:{readonly forecast:Forecast}) {
 const locale=useLocale(),zh=locale==="zh-TW",id=useId(),button=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 const [open,setOpen]=useState(false);const [at,setAt]=useState<number|null>(null);const rows=at===null?[]:groupDayparts(upcomingDayparts(forecast,at),locale);
 const title=zh?"早・中・晚穿衣建議":"Morning, midday and evening clothing advice";
 const words={morning:zh?"早":"Morning",midday:zh?"中":"Midday",evening:zh?"晚":"Evening"};
 function cancel(){if(timer.current)clearTimeout(timer.current);}
 function show(){cancel();setAt(Date.now());const box=panel.current,anchor=button.current;if(!box||!anchor)return;const r=anchor.getBoundingClientRect(),width=Math.min(360,innerWidth-32),top=r.bottom+8;
  box.style.width=`${width}px`;box.style.left=`${Math.max(16,Math.min(r.left,innerWidth-width-16))}px`;box.style.top=`${top}px`;box.style.maxHeight=`${Math.max(120,innerHeight-top-16)}px`;if(!box.matches(":popover-open"))box.showPopover();
 }
 function hideSoon(){cancel();timer.current=setTimeout(()=>panel.current?.hidePopover(),140);}
 const date=new Intl.DateTimeFormat(locale==="zh-TW"?"zh-TW":"en",{timeZone:"Asia/Taipei",month:"numeric",day:"numeric"});
 // "12/10 晚・12/11 早・中": each day once, then its parts.
 const when=(parts:DaypartGroup["parts"])=>parts.map((part,index)=>{const day=date.format(new Date(part.at)),same=index>0&&day===date.format(new Date(parts[index-1].at));return `${index?(zh?"・":", "):""}${same?"":`${day} `}${words[part.key]}`;}).join("");
 const range=(low:number|null,high:number|null)=>low===null||high===null?null:low===high?`${low}°C`:`${low}–${high}°C`;
 // "21–23°C｜體感　16–19°C｜雨　30%": how it feels only from the hourly forecast.
 const numbers=(row:DaypartGroup)=>{const gap=zh?"　":" ",air=range(row.minC,row.maxC),feels=range(row.feelsMinC,row.feelsMaxC);return [air??"—",feels?`${zh?"體感":"feels"}${gap}${feels}`:null,row.rainChance!==null?`${zh?"雨":"rain"}${gap}${row.rainChance}%`:null].filter(Boolean).join(zh?"｜":" | ");};
 return <div className={styles.adviceRow}>
  <button ref={button} type="button" className={styles.adviceTrigger} aria-label={title} title={title} aria-expanded={open} aria-controls={id} onPointerEnter={event=>{if(event.pointerType==="mouse")show();}} onPointerLeave={event=>{if(event.pointerType==="mouse")hideSoon();}} onFocus={()=>{if(document.documentElement.dataset.revealInput==="keyboard")show();}} onBlur={hideSoon} onClick={()=>{if(panel.current?.matches(":popover-open"))panel.current.hidePopover();else show();}}><HangerIcon/></button>
  <div ref={panel} id={id} popover="auto" role="region" aria-label={title} className={styles.advicePanel} onToggle={event=>setOpen(event.newState==="open")} onMouseEnter={cancel} onMouseLeave={hideSoon}>
   <strong>{title}</strong><ol>{rows.map(row=><li key={row.parts[0].key}><header>{when(row.parts)}</header>{row.hasForecast?<span className={styles.adviceNumbers}>{numbers(row)}</span>:null}
   <p>{row.hasForecast?row.advice??(zh?"溫度資料不足，暫不提供建議。":"Temperature data unavailable."):(zh?"此時段尚無預報。":"No forecast available for this period.")}</p></li>)}</ol>
   <small>{rows[0]?.hourly?(zh?"依氣象署逐時預報與體感溫度，建議相同的時段合併顯示。":"Based on the CWA hourly forecast and how it feels; times with the same advice are shown together."):(zh?"依氣象署 12 小時預報，建議相同的時段合併顯示。":"Based on CWA 12-hour forecasts; times with the same advice are shown together.")}</small>
  </div>
 </div>;
}
