"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { todayWeather, type WeatherResult } from "@/features/weather/actions/weather";
import { dressHint, skyKind } from "@/features/weather/forecast";
import { DropIcon, HangerIcon, SkyIcon, ThermometerIcon } from "@/features/weather/components/weather-icons";
import styles from "@/features/weather/components/weather-chip.module.css";

type Shown = WeatherResult | { readonly status: "loading" } | { readonly status: "denied" };

// The day's weather on Compose (ADR 0100): the range, the chance of rain and a word on what to wear.
// With no place chosen in Settings, it asks for the browser's location only when the member presses
// it, so opening Compose never pops a permission prompt. Nothing shows where there is no forecast.
export function WeatherChip() {
  const [shown, setShown] = useState<Shown>({ status: "loading" });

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
    return <button type="button" className={styles.chip} onClick={locate}><SkyIcon kind="partly" size={20} /><span>Today&apos;s weather</span></button>;
  }
  if (shown.status === "denied" || shown.status === "outside") {
    return (
      <Link href="/profile?section=settings" className={styles.chip} data-quiet>
        <SkyIcon kind="cloud" size={20} /><span>{shown.status === "outside" ? "Weather is for Taiwan only" : "Choose a place for the weather"}</span>
      </Link>
    );
  }

  const now = shown.forecast.periods[0];
  const range = now.minC !== null && now.maxC !== null ? `${now.minC}–${now.maxC}°C` : null;
  const hint = dressHint(now);
  const sky = [now.sky, now.feel].filter(Boolean).join(" · ");
  return (
    <span className={styles.chip} data-ready title={sky}>
      <span className={styles.sky}><SkyIcon kind={skyKind(now.skyCode, now.rainChance)} /></span>
      <span className={styles.place}>{shown.english}</span>
      {range ? <span className={styles.part}><ThermometerIcon />{range}</span> : null}
      {now.rainChance !== null ? <span className={styles.part} aria-label={`${now.rainChance}% chance of rain`}><DropIcon />{now.rainChance}%</span> : null}
      {hint ? <span className={styles.hint}><HangerIcon />{hint}</span> : null}
      {/* The data's licence asks for its source. */}
      <span className={styles.source}>CWA</span>
    </span>
  );
}
