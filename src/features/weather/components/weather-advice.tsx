"use client";
import {useEffect,useId,useRef,useState} from "react";
import type {Forecast} from "../forecast";
import {upcomingDayparts,detailedDressAdvice} from "../daypart-advice";
import {HangerIcon} from "./weather-icons";
import {useLocale} from "@/i18n/client";
import styles from "./weather-chip.module.css";
export function WeatherAdvice({forecast}:{readonly forecast:Forecast}) {
 const locale=useLocale(),zh=locale==="zh-TW",id=useId(),button=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 const [open,setOpen]=useState(false);const [at,setAt]=useState<number|null>(null);const rows=at===null?[]:upcomingDayparts(forecast,at);
 const title=zh?"早・中・晚穿衣建議":"Morning, midday and evening clothing advice";
 const words={morning:zh?"早":"Morning",midday:zh?"中":"Midday",evening:zh?"晚":"Evening"};
 function cancel(){if(timer.current)clearTimeout(timer.current);}
 function show(){cancel();setAt(Date.now());const box=panel.current,anchor=button.current;if(!box||!anchor)return;const r=anchor.getBoundingClientRect(),width=Math.min(360,innerWidth-32),top=r.bottom+8;
  box.style.width=`${width}px`;box.style.left=`${Math.max(16,Math.min(r.left,innerWidth-width-16))}px`;box.style.top=`${top}px`;box.style.maxHeight=`${Math.max(120,innerHeight-top-16)}px`;if(!box.matches(":popover-open"))box.showPopover();
 }
 function hideSoon(){cancel();timer.current=setTimeout(()=>panel.current?.hidePopover(),140);}
 const date=new Intl.DateTimeFormat(locale==="zh-TW"?"zh-TW":"en",{timeZone:"Asia/Taipei",month:"numeric",day:"numeric"});
 return <div className={styles.adviceRow}>
  <button ref={button} type="button" className={styles.adviceTrigger} aria-label={title} title={title} aria-expanded={open} aria-controls={id} onPointerEnter={event=>{if(event.pointerType==="mouse")show();}} onPointerLeave={event=>{if(event.pointerType==="mouse")hideSoon();}} onFocus={event=>{if(event.currentTarget.matches(":focus-visible"))show();}} onBlur={hideSoon} onClick={()=>{if(panel.current?.matches(":popover-open"))panel.current.hidePopover();else show();}}><HangerIcon/></button>
  <div ref={panel} id={id} popover="auto" role="region" aria-label={title} className={styles.advicePanel} onToggle={event=>setOpen(event.newState==="open")} onMouseEnter={cancel} onMouseLeave={hideSoon}>
   <strong>{title}</strong><ol>{rows.map(row=><li key={row.key}><header><span>{date.format(new Date(row.at))} · {words[row.key]}</span>{row.period?<span>{row.period.minC!==null&&row.period.maxC!==null?`${row.period.minC}–${row.period.maxC}°C`:"—"}</span>:null}</header>
   <p>{row.period?detailedDressAdvice(row.period,locale)??(zh?"溫度資料不足，暫不提供建議。":"Temperature data unavailable."):(zh?"此時段尚無預報。":"No forecast available for this period.")}</p></li>)}</ol>
   <small>{zh?"依氣象署 12 小時區間提供建議，早午可能共用同一筆預報。":"Based on CWA 12-hour intervals; morning and midday may share a forecast."}</small>
  </div>
 </div>;
}
