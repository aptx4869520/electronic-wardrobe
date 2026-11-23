"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MorphSelect } from "@/components/morph-select/morph-select";
import { FeedbackIcon, feedbackHost, useActionFeedback } from "@/components/action-feedback/action-feedback";
import { setCurrency, setWeatherPlace } from "@/features/preferences/actions/preferences";
import { currencyLabel, PRICE_CURRENCIES } from "@/features/preferences/money";
import { WEATHER_PLACES } from "@/features/weather/places";
import { setLocale } from "@/i18n/actions";
import { useLocale, useMessages } from "@/i18n/client";
import { LOCALE_NAMES, LOCALES } from "@/i18n/locales";
import styles from "@/features/preferences/components/preference-controls.module.css";

const AUTOMATIC = "";
const LANGUAGE_OPTIONS = LOCALES.map((locale) => ({ value: locale, label: LOCALE_NAMES[locale] }));

// Settings → Language (owner, 2026-11-23): the whole site's language, kept in this browser.
export function LanguageSetting() {
  const router = useRouter();
  const feedback = useActionFeedback();
  const locale = useLocale();

  function change(next: string) {
    void feedback.run(async () => {
      const result = await setLocale(next);
      if (!result.ok) return false;
      router.refresh();
      return true;
    });
  }

  return (
    <span className={styles.control}>
      <span className={`${styles.status} ${feedbackHost}`} aria-hidden="true"><FeedbackIcon state={feedback.state} round={feedback.round}>{null}</FeedbackIcon></span>
      <MorphSelect className={styles.select} ariaLabel="Language / 語言" value={locale} options={LANGUAGE_OPTIONS}
        onChange={change} disabled={feedback.busy} />
    </span>
  );
}

// Settings → Preferences (owner, 2026-11-23): the currency the member's prices are in. `chosen` is
// false while it only follows their country, so the list says so.
export function CurrencySetting({ currency, chosen }: { readonly currency: string; readonly chosen: boolean }) {
  const router = useRouter();
  const feedback = useActionFeedback();
  const label = useMessages().settings.currency;
  const locale = useLocale();
  const currencyOptions = PRICE_CURRENCIES.map((code) => ({ value: code, label: currencyLabel(code, locale) }));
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
      <MorphSelect className={styles.select} ariaLabel={label} value={value} options={currencyOptions}
        placeholder={chosen ? undefined : label} onChange={change} disabled={feedback.busy} />
    </span>
  );
}

// The place the day's weather is for: automatic (the browser's location) or a county or city.
export function WeatherPlaceSetting({ place }: { readonly place: string | null }) {
  const feedback = useActionFeedback();
  const t = useMessages().settings;
  const locale = useLocale();
  // Places by their English name in English, by the CWA's own name in Chinese.
  const placeOptions = [
    { value: AUTOMATIC, label: t.weatherAutomatic },
    ...WEATHER_PLACES.map((entry) => ({ value: entry.name, label: locale === "en" ? `${entry.english} · ${entry.name}` : entry.name })),
  ];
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
      <MorphSelect className={styles.select} ariaLabel={t.weather} value={value} options={placeOptions}
        onChange={change} disabled={feedback.busy} />
    </span>
  );
}
