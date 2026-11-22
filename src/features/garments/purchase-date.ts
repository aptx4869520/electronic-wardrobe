// A purchase date (ADR 0099): YYYY-MM-DD, a real day, not in the future (a day's grace for time zones).
// "" or absent is no date; undefined means it was not a date.
export function purchaseDate(value: unknown, today = new Date()): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const at = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== value || value < "1900-01-01") return undefined;
  return at.getTime() > today.getTime() + 86_400_000 ? undefined : value;
}
