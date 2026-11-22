"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { todayWeather, type WeatherResult } from "@/features/weather/actions/weather";
import { dressHint } from "@/features/weather/forecast";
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
    return <button type="button" className={styles.chip} onClick={locate}><SunIcon /><span>Today&apos;s weather</span></button>;
  }
  if (shown.status === "denied" || shown.status === "outside") {
    return (
      <Link href="/profile?section=settings" className={styles.chip} data-quiet>
        <SunIcon /><span>{shown.status === "outside" ? "Weather is for Taiwan only" : "Choose a place for the weather"}</span>
      </Link>
    );
  }

  const now = shown.forecast.periods[0];
  const range = now.minC !== null && now.maxC !== null ? `${now.minC}–${now.maxC}°C` : null;
  const rain = now.rainChance !== null ? `${now.rainChance}% rain` : null;
  const hint = dressHint(now);
  return (
    <span className={styles.chip} title={[now.sky, now.feel].filter(Boolean).join(" · ")}>
      <SunIcon />
      <span className={styles.place}>{shown.english}</span>
      {[range, rain].filter(Boolean).map((part) => <span key={part} className={styles.part}>{part}</span>)}
      {hint ? <span className={styles.hint}>{hint}</span> : null}
      {/* The data's licence asks for its source. */}
      <span className={styles.source}>CWA</span>
    </span>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
      <circle cx="8" cy="8" r="3" />
      <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" />
    </svg>
  );
}
