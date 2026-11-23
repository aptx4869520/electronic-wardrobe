"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BackIcon, CalendarIcon, ForwardIcon } from "@/components/icons/action-icons";
import styles from "@/components/date-picker/date-picker.module.css";
import { useLocale, useMessages } from "@/i18n/client";
import type { Locale } from "@/i18n/locales";

// One date field for the whole site (owner, 2026-11-22): at rest only a calendar icon, or the chosen
// day written out ("22 Nov 2026"), never the browser's "yyyy/mm/dd". Pressing it opens a small month
// in the site's own look. Values are "YYYY-MM-DD", "" for none.

// Written in the page's language (owner, 2026-11-23): "22 Nov 2026" / "2026年11月22日".
const tag = (locale: Locale) => (locale === "zh-TW" ? "zh-TW" : "en-GB");
const LABEL = (locale: Locale) => new Intl.DateTimeFormat(tag(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const MONTH = (locale: Locale) => new Intl.DateTimeFormat(tag(locale), { month: "long", year: "numeric", timeZone: "UTC" });

const iso = (year: number, month: number, day: number) =>
  `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

export function todayIso(): string {
  const now = new Date();
  return iso(now.getFullYear(), now.getMonth(), now.getDate());
}

export function formatDay(value: string, locale: Locale = "en"): string {
  return LABEL(locale).format(new Date(`${value}T00:00:00Z`));
}

// The days shown for a month, Monday first, with blanks before the 1st.
export function monthCells(year: number, month: number): readonly (string | null)[] {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const lead = (first + 6) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, index) => iso(year, month, index + 1))];
}

interface DatePickerProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly label: string;
  readonly min?: string;
  readonly max?: string;
  readonly tone?: "light" | "dark";
  readonly disabled?: boolean;
  // Words beside the icon when no day is chosen; none by default, so it is only the icon.
  readonly emptyText?: string;
}

export function DatePicker({ value, onChange, label, min, max, tone = "light", disabled, emptyText }: DatePickerProps) {
  const locale = useLocale();
  const t = useMessages().common.datePicker;
  const day = (value: string) => formatDay(value, locale);
  const [open, setOpen] = useState(false);
  const start = value || (max && max < todayIso() ? max : todayIso());
  const [view, setView] = useState({ year: Number(start.slice(0, 4)), month: Number(start.slice(5, 7)) - 1 });
  const root = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  // The month opens in the page's top layer (a popover), above a piece's record, which is a modal
  // dialog, and never cut by a panel that clips or scrolls.
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const popId = useId();
  const today = todayIso();
  const cells = useMemo(() => monthCells(view.year, view.month), [view]);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!root.current?.contains(target) && !pop.current?.contains(target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  // Below the field, or above it when the screen ends first; always inside the screen's sides. It
  // follows the field every frame while open, so a panel that slides or scrolls carries it along.
  useLayoutEffect(() => {
    if (!open) return;
    const element = pop.current;
    if (element && !element.matches(":popover-open")) element.showPopover();
    let frame = 0;
    const follow = () => {
      const field = root.current?.getBoundingClientRect();
      const box = pop.current?.getBoundingClientRect();
      if (field && box) {
        const gap = 8;
        const below = field.bottom + gap + box.height <= window.innerHeight - gap;
        const top = Math.round(below ? field.bottom + gap : Math.max(gap, field.top - gap - box.height));
        const left = Math.round(Math.min(Math.max(gap, field.left), window.innerWidth - box.width - gap));
        setPlace((was) => (was && was.top === top && was.left === left ? was : { top, left }));
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [open]);

  function toggle() {
    if (!open) {
      setPlace(null);
      const at = value || (max && max < today ? max : today);
      setView({ year: Number(at.slice(0, 4)), month: Number(at.slice(5, 7)) - 1 });
    }
    setOpen((was) => !was);
  }

  const step = (by: number) => setView(({ year, month }) => {
    const next = new Date(Date.UTC(year, month + by, 1));
    return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
  });
  const nextFirst = view.month === 11 ? iso(view.year + 1, 0, 1) : iso(view.year, view.month + 1, 1);
  const outside = (day: string) => (min !== undefined && day < min) || (max !== undefined && day > max);
  const pick = (day: string) => { onChange(day); setOpen(false); };

  return (
    <div className={styles.root} data-tone={tone} ref={root}>
      <button type="button" className={styles.trigger} data-empty={!value || undefined} onClick={toggle} disabled={disabled}
        aria-label={value ? `${label}: ${day(value)}` : label} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? popId : undefined}
        title={label}>
        <CalendarIcon />
        {value ? <span>{day(value)}</span> : emptyText ? <span className={styles.empty}>{emptyText}</span> : null}
      </button>
      {open ? (
        <div className={styles.pop} id={popId} role="dialog" aria-label={label} ref={pop} data-tone={tone} popover="manual"
          style={place ? { top: place.top, left: place.left } : { top: 0, left: 0, visibility: "hidden" }}>
          <div className={styles.head}>
            <button type="button" className={styles.nav} onClick={() => step(-1)} aria-label={t.previous}><BackIcon /></button>
            <span className={styles.month}>{MONTH(locale).format(new Date(Date.UTC(view.year, view.month, 1)))}</span>
            <button type="button" className={styles.nav} onClick={() => step(1)} aria-label={t.next}
              disabled={max !== undefined && nextFirst > max}>
              <ForwardIcon />
            </button>
          </div>
          <div className={styles.grid} role="grid">
            {t.weekdays.map((weekday, index) => <span key={`w${index}`} className={styles.weekday} aria-hidden="true">{weekday}</span>)}
            {cells.map((day, index) => day ? (
              <button key={day} type="button" className={styles.day} onClick={() => pick(day)} disabled={outside(day)}
                aria-pressed={day === value} data-today={day === today || undefined} aria-label={formatDay(day, locale)}>
                {Number(day.slice(8))}
              </button>
            ) : <span key={`b${index}`} />)}
          </div>
          <div className={styles.foot}>
            {value ? <button type="button" className={styles.link} onClick={() => pick("")}>{t.clear}</button> : <span />}
            {outside(today) ? null : <button type="button" className={styles.link} onClick={() => pick(today)}>{t.today}</button>}
          </div>
        </div>
      ) : null}
    </div>
  );
}
