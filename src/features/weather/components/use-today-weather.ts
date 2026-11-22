"use client";

import { useEffect, useState } from "react";
import { todayWeather, type WeatherResult } from "@/features/weather/actions/weather";

// The day's weather without asking (owner, 2026-11-23, for Calendar's today): the place chosen in
// Settings, or the browser's location only when the member has already allowed it. Never prompts;
// null while loading or when there is nothing to show.
export function useQuietTodayWeather(enabled: boolean): Extract<WeatherResult, { status: "ready" }> | null {
  const [ready, setReady] = useState<Extract<WeatherResult, { status: "ready" }> | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const keep = (result: WeatherResult) => { if (live && result.status === "ready") setReady(result); };
    void todayWeather().then(async (result) => {
      if (result.status !== "needs-location") { keep(result); return; }
      // Only a location the member already shared; a prompt here would come out of nowhere.
      const permission = await navigator.permissions?.query({ name: "geolocation" }).catch(() => null);
      if (permission?.state !== "granted") return;
      navigator.geolocation.getCurrentPosition(
        (position) => void todayWeather({ lat: position.coords.latitude, lon: position.coords.longitude }).then(keep),
        () => undefined,
        { maximumAge: 30 * 60 * 1000, timeout: 10_000 },
      );
    });
    return () => { live = false; };
  }, [enabled]);

  return ready;
}
