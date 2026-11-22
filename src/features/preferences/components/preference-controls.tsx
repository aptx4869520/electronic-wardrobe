"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MorphSelect } from "@/components/morph-select/morph-select";
import { FeedbackIcon, feedbackHost, useActionFeedback } from "@/components/action-feedback/action-feedback";
import { setCurrency, setWeatherPlace } from "@/features/preferences/actions/preferences";
import { currencyLabel, PRICE_CURRENCIES } from "@/features/preferences/money";
import { WEATHER_PLACES } from "@/features/weather/places";
import styles from "@/features/preferences/components/preference-controls.module.css";

const CURRENCY_OPTIONS = PRICE_CURRENCIES.map((code) => ({ value: code, label: currencyLabel(code) }));
const AUTOMATIC = "";
const PLACE_OPTIONS = [
  { value: AUTOMATIC, label: "Where I am (automatic)" },
  ...WEATHER_PLACES.map((place) => ({ value: place.name, label: `${place.english} · ${place.name}` })),
];

// Settings → Preferences (owner, 2026-11-23): the currency the member's prices are in. `chosen` is
// false while it only follows their country, so the list says so.
export function CurrencySetting({ currency, chosen }: { readonly currency: string; readonly chosen: boolean }) {
  const router = useRouter();
  const feedback = useActionFeedback();
  const [value, setValue] = useState(currency);

  function change(next: string) {
    const before = value;
    setValue(next);
    void feedback.run(async () => {
      const result = await setCurrency(next);
      if (!result.ok) { setValue(before); return false; }
      router.refresh();
      return true;
    });
  }

  return (
    <span className={styles.control}>
      <span className={`${styles.status} ${feedbackHost}`} aria-hidden="true"><FeedbackIcon state={feedback.state} round={feedback.round}>{null}</FeedbackIcon></span>
      <MorphSelect className={styles.select} ariaLabel="Currency" value={value} options={CURRENCY_OPTIONS}
        placeholder={chosen ? undefined : "From your country"} onChange={change} disabled={feedback.busy} />
    </span>
  );
}

// The place the day's weather is for: automatic (the browser's location) or a county or city.
export function WeatherPlaceSetting({ place }: { readonly place: string | null }) {
  const feedback = useActionFeedback();
  const [value, setValue] = useState(place ?? AUTOMATIC);

  function change(next: string) {
    const before = value;
    setValue(next);
    void feedback.run(async () => {
      const result = await setWeatherPlace(next === AUTOMATIC ? null : next);
      if (!result.ok) { setValue(before); return false; }
      return true;
    });
  }

  return (
    <span className={styles.control}>
      <span className={`${styles.status} ${feedbackHost}`} aria-hidden="true"><FeedbackIcon state={feedback.state} round={feedback.round}>{null}</FeedbackIcon></span>
      <MorphSelect className={styles.select} ariaLabel="Weather place" value={value} options={PLACE_OPTIONS}
        onChange={change} disabled={feedback.busy} />
    </span>
  );
}
