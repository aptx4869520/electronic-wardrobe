"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { clearCalendarDay, setCalendarDay } from "@/features/calendar/actions/calendar";
import { localDay, shiftMonth, type CalendarDay } from "@/features/calendar/calendar-day";
import { MonthPicker } from "@/features/calendar/components/month-picker";
import { OpenIcon, SwapIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { GarmentImage } from "@/features/garments/components/garment-image";
import archiveStyles from "@/features/garments/components/archive.module.css";
import styles from "@/features/calendar/components/outfit-calendar.module.css";
import { useQuietTodayWeather } from "@/features/weather/components/use-today-weather";
import { SkyIcon } from "@/features/weather/components/weather-icons";
import { skyKind } from "@/features/weather/forecast";
import type { WeatherResult } from "@/features/weather/actions/weather";
import { useLocale, useMessages } from "@/i18n/client";

// Today's sky in the corner of its day (owner, 2026-11-23): the picture, the range when hovered.
function DayWeather({ weather }: { readonly weather: Extract<WeatherResult, { status: "ready" }> }) {
  const messages = useMessages();
  const now = weather.forecast.periods[0];
  const range = now.minC !== null && now.maxC !== null ? `${now.minC}–${now.maxC}°C` : null;
  const label = [weather.english, range, now.rainChance !== null ? messages.weather.rainChance(now.rainChance) : null].filter(Boolean).join(" · ");
  return (
    <span className={styles.dayWeather} title={label} aria-label={label} role="img">
      <SkyIcon kind={skyKind(now.skyCode, now.rainChance)} size={17} />
    </span>
  );
}

interface CalendarGarment {
  readonly id: string;
  readonly name: string;
  readonly imageUrl: string;
  // In the archive (owner, 2026-11-26): still shown on the days it was worn, marked.
  readonly archived?: boolean;
}

interface CalendarLook {
  readonly id: string;
  readonly name: string;
  readonly garmentIds: readonly string[];
}


const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
// The member's own today, read in the browser (the server does not know their time zone).
const subscribeNever = () => () => undefined;
const useToday = () => useSyncExternalStore(subscribeNever, () => localDay(), () => "");

// The outfit calendar (ADR 0043): a month of days, each with the saved look worn (before today) or
// planned (today and after). A day shows its look's pieces; an empty day offers the saved looks.
export function OutfitCalendar({ month, grid, days, member, garments, looks }: {
  readonly month: string;
  readonly grid: readonly string[];
  readonly days: readonly CalendarDay[];
  readonly member: boolean;
  readonly garments: readonly CalendarGarment[];
  readonly looks: readonly CalendarLook[];
}) {
  const t = useMessages().compose.calendar;
  const archivedLabel = useMessages().closet.archive.inLook;
  const intlLocale = useLocale() === "zh-TW" ? "zh-TW" : "en";
  const MONTH_LABEL = new Intl.DateTimeFormat(intlLocale, { month: "long", year: "numeric", timeZone: "UTC" });
  const DAY_LABEL = new Intl.DateTimeFormat(intlLocale, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const today = useToday();
  const weather = useQuietTodayWeather(member);
  const [entries, setEntries] = useState(() => new Map(days.map((entry) => [entry.day, entry])));
  const [picked, setPicked] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const byId = useMemo(() => new Map(garments.map((garment) => [garment.id, garment])), [garments]);
  const lookIds = useMemo(() => new Set(looks.map((look) => look.id)), [looks]);

  // Today when it is in this month, else the month's first day.
  const selected = picked ?? (grid.includes(today) && today.startsWith(month) ? today : `${month}-01`);
  const entry = entries.get(selected) ?? null;
  const planned = today !== "" && selected >= today;

  function select(day: string) {
    setPicked(day);
    setChoosing(false);
    setMessage("");
  }

  async function putLook(lookId: string) {
    setBusy(true);
    setMessage("");
    const result = await setCalendarDay({ day: selected, lookId });
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    const saved = result.day;
    if (saved) setEntries((current) => new Map(current).set(saved.day, saved));
    setChoosing(false);
  }

  async function clear() {
    setBusy(true);
    setMessage("");
    const result = await clearCalendarDay({ day: selected });
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setEntries((current) => {
      const next = new Map(current);
      next.delete(selected);
      return next;
    });
  }

  return (
    <div className={styles.page}>
      <section className={styles.month} aria-labelledby="calendar-title">
        <header className={styles.monthHeader}>
          <MonthPicker month={month} label={MONTH_LABEL.format(asDate(`${month}-01`))} today={today} />
          {/* Today apart from the arrows: stepping and jumping back are different moves. */}
          <nav className={styles.monthNav} aria-label={t.monthsNav}>
            {/* Packing lists (ADR 0099) start from here: trips are planned by the calendar. */}
            <Link href="/packing" className={styles.todayLink}>{t.packing}</Link>
            {today.startsWith(month) ? (
              <span className={styles.todayLink} aria-disabled="true">{t.today}</span>
            ) : (
              <Link href="/calendar" className={styles.todayLink}>{t.today}</Link>
            )}
            <Link href={`/calendar?month=${shiftMonth(month, -1)}`} aria-label={t.previousMonth}>‹</Link>
            <Link href={`/calendar?month=${shiftMonth(month, 1)}`} aria-label={t.nextMonth}>›</Link>
          </nav>
        </header>

        <div className={styles.grid} role="grid" aria-labelledby="calendar-title">
          {t.weekdays.map((weekday) => (
            <span key={weekday} className={styles.weekday} role="columnheader">{weekday}</span>
          ))}
          {grid.map((day) => {
            const onDay = entries.get(day);
            const pieces = (onDay?.garmentIds ?? []).flatMap((id) => byId.get(id) ?? []).slice(0, 3);
            return (
              <button
                key={day}
                type="button"
                role="gridcell"
                className={styles.day}
                data-outside={!day.startsWith(month)}
                data-today={day === today}
                data-selected={day === selected}
                data-planned={Boolean(onDay) && today !== "" && day >= today}
                aria-label={`${DAY_LABEL.format(asDate(day))}${onDay ? `, ${onDay.lookName}` : ""}`}
                onClick={() => select(day)}
              >
                {/* Today's sky beside its date, small (owner, 2026-11-23); the forecast covers today only. */}
                <span className={styles.dayHead}>
                  <span className={styles.dayNumber}>{Number(day.slice(8))}</span>
                  {day === today && weather ? <DayWeather weather={weather} /> : null}
                </span>
                {pieces.length > 0 ? (
                  <span className={styles.dayPieces} aria-hidden="true">
                    {pieces.map((garment) => (
                      <span className={styles.dayPiece} key={garment.id}>
                        <GarmentImage src={garment.imageUrl} alt="" fill sizes="36px" />
                      </span>
                    ))}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      <aside className={styles.panel} aria-live="polite">
        <p className={styles.panelDate}>
          {DAY_LABEL.format(asDate(selected))}
          {entry ? <span>{planned ? t.planned : t.worn}</span> : null}
        </p>

        {!member ? (
          <p className={styles.note}>
            {t.signInNote}{" "}
            <Link href="/login?next=/calendar">{t.signIn}</Link>
          </p>
        ) : entry && !choosing ? (
          <>
            <div className={styles.lookTitle}>
              <h2>{entry.lookName}</h2>
              <button
                type="button"
                className={`${styles.removeDay} ${reveal.named}`}
                onClick={clear}
                disabled={busy}
                aria-label={t.removeDay}
                data-name={t.removeDay}
              >
                <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <ul className={styles.pieceList}>
              {entry.garmentIds.map((id) => {
                const garment = byId.get(id);
                return (
                  <li key={id} data-gone={!garment}>
                    {garment ? (
                      <span className={styles.pieceThumb}><GarmentImage src={garment.imageUrl} alt="" fill sizes="40px" /></span>
                    ) : <span className={styles.pieceThumb} />}
                    {garment?.name ?? t.deletedPiece}
                    {garment?.archived ? <span className={archiveStyles.inLook}>{archivedLabel}</span> : null}
                  </li>
                );
              })}
            </ul>
            {entry.note ? <p className={styles.note}>{entry.note}</p> : null}
            <div className={styles.actions}>
              <button type="button" className={reveal.reveal} onClick={() => setChoosing(true)} disabled={busy}>
                <span className={reveal.label}>{t.changeLook}</span><SwapIcon />
              </button>
              {entry.outfitId && lookIds.has(entry.outfitId) ? (
                <Link className={reveal.reveal} href={`/outfits?look=${encodeURIComponent(entry.outfitId)}`}>
                  <span className={reveal.label}>{t.openInCompose}</span><OpenIcon />
                </Link>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <h2>{entry ? t.chooseAnother : planned ? t.planLook : t.whatWorn}</h2>
            {looks.length === 0 ? (
              <p className={styles.note}>
                {t.saveFirstBefore}<Link href="/outfits">{t.compose}</Link>{t.saveFirstAfter}
              </p>
            ) : (
              <ul className={styles.lookList}>
                {looks.map((look) => (
                  <li key={look.id}>
                    {/* Name first, then the pieces: the same order as Model's saved looks. */}
                    <button type="button" onClick={() => putLook(look.id)} disabled={busy}>
                      <span className={styles.lookName}>{look.name}</span>
                      <span className={styles.lookPieces} aria-hidden="true">
                        {look.garmentIds.slice(0, 4).flatMap((id) => {
                          const garment = byId.get(id);
                          return garment ? [
                            <span className={styles.pieceThumb} key={id}><GarmentImage src={garment.imageUrl} alt="" fill sizes="40px" /></span>,
                          ] : [];
                        })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {entry ? <button type="button" className={styles.quiet} onClick={() => setChoosing(false)}>{t.cancel}</button> : null}
          </>
        )}
        {message ? <p className={styles.message} role="alert">{message}</p> : null}
      </aside>
    </div>
  );
}
