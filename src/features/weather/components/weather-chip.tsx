"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { todayWeather, type WeatherResult } from "@/features/weather/actions/weather";
import { AnimatePresence, motion } from "motion/react";
import { MOTION } from "@/lib/config/motion";
import type { Forecast } from "../forecast";
import { skyKind } from "@/features/weather/forecast";
import { DropIcon, SkyIcon, ThermometerIcon } from "@/features/weather/components/weather-icons";
import { useLocale, useMessages } from "@/i18n/client";
import { WeatherAdvice } from "./weather-advice";
import styles from "@/features/weather/components/weather-chip.module.css";

type Shown = WeatherResult | { readonly status: "loading" } | { readonly status: "denied" };

// The day's weather on Compose (ADR 0100): the range, the chance of rain and a word on what to wear.
// With no place chosen in Settings, it asks for the browser's location only when the member presses
// it, so opening Compose never pops a permission prompt. Nothing shows where there is no forecast.
export function WeatherChip() {
  const [shown, setShown] = useState<Shown>({ status: "loading" });
  const t = useMessages().weather;

  useEffect(() => {
    let live = true;
    void todayWeather().then((result) => { if (live) setShown(result); });
    return () => { live = false; };
  }, []);

  function locate() {
    if (!("geolocation" in navigator)) { setShown({ status: "denied" }); return; }
    setShown({ status: "loading" });
    navigator.geolocation.getCurrentPosition(
      (position) => void todayWeather({ lat: position.coords.latitude, lon: position.coords.longitude }).then(setShown),
      () => setShown({ status: "denied" }),
      { maximumAge: 30 * 60 * 1000, timeout: 10_000 },
    );
  }

  if (shown.status === "loading") return <span className={styles.chip} aria-busy="true" data-quiet />;
  if (shown.status === "unavailable") return null;
  if (shown.status === "needs-location") {
    return <button type="button" className={styles.chip} onClick={locate}><SkyIcon kind="partly" size={20} /><span>{t.today}</span></button>;
  }
  if (shown.status === "denied" || shown.status === "outside") {
    return (
      <Link href="/profile?section=settings" className={styles.chip} data-quiet>
        <SkyIcon kind="cloud" size={20} /><span>{shown.status === "outside" ? t.outside : t.choosePlace}</span>
      </Link>
    );
  }

  return <ReadyWeather forecast={shown.forecast} english={shown.english}/>;
}

// Kept separate so the exact summary/fold interaction can be checked with fixed forecast data.
export function ReadyWeather({forecast,english}:{readonly forecast:Forecast;readonly english:string}) {
  const [folded,setFolded]=useFolded();
  const [pressing,setPressing]=useState(false);
  const pressTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const locale=useLocale(),t=useMessages().weather;
  useEffect(()=>()=>{if(pressTimer.current)clearTimeout(pressTimer.current);},[]);
  function toggle(){
    if(pressTimer.current)return;
    setPressing(true);
    pressTimer.current=setTimeout(()=>{setFolded(!folded);setPressing(false);pressTimer.current=null;},MOTION.weather.pressMs);
  }
  const now = forecast.periods[0];
  // The place by its English name in English, by the CWA's own name in Chinese.
  const place = locale === "en" ? english : forecast.place;
  const range = now.minC !== null && now.maxC !== null ? `${now.minC}–${now.maxC}°C` : null;
  // The data's licence asks for its source; it is named in the hover text rather than on the pill.
  // The place comes first there, since a long name may be cut short on the pill.
  const title = [place, now.sky, now.feel, t.source].filter(Boolean).join(" · ");
  // Pressing the pill folds it to the sky alone and back (owner, 2026-11-23); remembered per browser.
  return (
    <div className={styles.weatherStack}>
    <button type="button" className={styles.chip} data-ready data-folded={folded || undefined} title={title}
      aria-expanded={!folded} aria-label={folded ? t.showDetails(place) : undefined}
      data-pressing={pressing || undefined} onClick={toggle}
      style={{"--weather-press-ms":`${MOTION.weather.pressMs}ms`} as CSSProperties}>
      <span className={styles.sky}><SkyIcon kind={skyKind(now.skyCode, now.rainChance)} /></span>
      <AnimatePresence initial={false}>
        {!folded ? <motion.span key="weather-details" className={styles.details}
          initial={{width:0,opacity:0,marginLeft:0}} animate={{width:"auto",opacity:1,marginLeft:10}}
          exit={{width:0,opacity:0,marginLeft:0}}
          transition={{duration:MOTION.weather.foldSeconds,ease:MOTION.easing.enter}}>
          <span className={styles.detailsInner}>
            <span className={styles.place}>{place}</span>
            {range ? <span className={styles.part}><ThermometerIcon />{range}</span> : null}
            {now.rainChance !== null ? <span className={styles.part} aria-label={t.rainChance(now.rainChance)}><DropIcon />{now.rainChance}%</span> : null}
          </span>
        </motion.span> : null}
      </AnimatePresence>
    </button>
    <WeatherAdvice forecast={forecast}/>
    </div>
  );
}

const FOLDED_KEY = "ordrobe.weather.folded";
const foldListeners = new Set<() => void>();
function readFolded(): boolean {
  try { return window.localStorage.getItem(FOLDED_KEY) !== "0"; } catch { return true; }
}
// Whether the pill shows the sky alone: yes until the member opens it (owner, 2026-12-11); kept in this browser only.
function useFolded(): [boolean, (next: boolean) => void] {
  const folded = useSyncExternalStore(
    (listener) => { foldListeners.add(listener); return () => foldListeners.delete(listener); },
    readFolded,
    () => true,
  );
  const set = (next: boolean) => {
    try { window.localStorage.setItem(FOLDED_KEY, next ? "1" : "0"); } catch { /* private window: this visit only */ }
    foldListeners.forEach((listener) => listener());
  };
  return [folded, set];
}
