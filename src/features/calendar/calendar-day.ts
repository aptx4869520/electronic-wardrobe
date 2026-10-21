// Outfit calendar (ADR 0043): one saved look per day. A day before today is what was worn; today
// and later is a plan. Days are the member's own calendar dates, "YYYY-MM-DD".

export interface CalendarDay {
  readonly day: string;
  // The pieces as chosen, kept even if the saved look changes later.
  readonly garmentIds: readonly string[];
  readonly outfitId: string | null;
  readonly lookName: string;
  readonly note: string | null;
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

// A real calendar date in "YYYY-MM-DD" form.
export function isCalendarDay(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = DAY.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 2000 && year <= 2100
    && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// The local date of `now` as "YYYY-MM-DD" (the browser's own day, not UTC's).
export function localDay(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const pad = (value: number) => String(value).padStart(2, "0");
const iso = (date: Date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

// "YYYY-MM" from a query value, or null.
export function parseMonth(value: unknown): string | null {
  return typeof value === "string" && /^\d{4}-\d{2}$/.test(value) && isCalendarDay(`${value}-01`) ? value : null;
}

export function shiftMonth(month: string, by: number): string {
  const [year, index] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, index - 1 + by, 1));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
}

// The weeks shown for a month, Monday first: whole weeks from the one holding the 1st to the one
// holding the last day.
export function monthGrid(month: string): readonly string[] {
  const [year, index] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, index - 1, 1));
  const last = new Date(Date.UTC(year, index, 0));
  const start = new Date(first);
  start.setUTCDate(first.getUTCDate() - ((first.getUTCDay() + 6) % 7));
  const end = new Date(last);
  end.setUTCDate(last.getUTCDate() + ((7 - last.getUTCDay()) % 7));
  const days: string[] = [];
  for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) days.push(iso(date));
  return days;
}
