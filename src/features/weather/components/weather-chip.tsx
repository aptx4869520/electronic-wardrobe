"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { todayWeather, type WeatherResult } from "@/features/weather/actions/weather";
import { dressHint, skyKind } from "@/features/weather/forecast";
import { DropIcon, HangerIcon, SkyIcon, ThermometerIcon } from "@/features/weather/components/weather-icons";
import { useLocale, useMessages } from "@/i18n/client";
import styles from "@/features/weather/components/weather-chip.module.css";

type Shown = WeatherResult | { readonly status: "loading" } | { readonly status: "denied" };

// The day's weather on Compose (ADR 0100): the range, the chance of rain and a word on what to wear.
// With no place chosen in Settings, it asks for the browser's location only when the member presses
// it, so opening Compose never pops a permission prompt. Nothing shows where there is no forecast.
export function WeatherChip() {
  const [shown, setShown] = useState<Shown>({ status: "loading" });
  const [folded, setFolded] = useFolded();
  const t = useMessages().weather;
  const locale = useLocale();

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

  const now = shown.forecast.periods[0];
  // The place by its English name in English, by the CWA's own name in Chinese.
  const place = locale === "en" ? shown.english : shown.forecast.place;
  const range = now.minC !== null && now.maxC !== null ? `${now.minC}–${now.maxC}°C` : null;
  const hint = dressHint(now, t.hint);
  // The data's licence asks for its source; it is named in the hover text rather than on the pill.
  const title = [now.sky, now.feel, t.source].filter(Boolean).join(" · ");
  // Pressing the pill folds it to the sky alone and back (owner, 2026-11-23); remembered per browser.
  return (
    <button type="button" className={styles.chip} data-ready data-folded={folded || undefined} title={title}
      aria-expanded={!folded} aria-label={folded ? t.showDetails(place) : undefined}
      onClick={() => setFolded(!folded)}>
      <span className={styles.sky}><SkyIcon kind={skyKind(now.skyCode, now.rainChance)} /></span>
      {folded ? null : (
        <>
          <span className={styles.place}>{place}</span>
          {range ? <span className={styles.part}><ThermometerIcon />{range}</span> : null}
          {now.rainChance !== null ? <span className={styles.part} aria-label={t.rainChance(now.rainChance)}><DropIcon />{now.rainChance}%</span> : null}
          {hint ? <span className={styles.hint}><HangerIcon />{hint}</span> : null}
        </>
      )}
    </button>
  );
}

const FOLDED_KEY = "ordrobe.weather.folded";
const foldListeners = new Set<() => void>();
function readFolded(): boolean {
  try { return window.localStorage.getItem(FOLDED_KEY) === "1"; } catch { return false; }
}
// Whether the pill shows the sky alone; kept in this browser only.
function useFolded(): [boolean, (next: boolean) => void] {
  const folded = useSyncExternalStore(
    (listener) => { foldListeners.add(listener); return () => foldListeners.delete(listener); },
    readFolded,
    () => false,
  );
  const set = (next: boolean) => {
    try { window.localStorage.setItem(FOLDED_KEY, next ? "1" : "0"); } catch { /* private window: this visit only */ }
    foldListeners.forEach((listener) => listener());
  };
  return [folded, set];
}
