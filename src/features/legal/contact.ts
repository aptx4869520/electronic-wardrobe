// The address members write to about their data or the terms. Kept out of the repository: set
// CONTACT_EMAIL in Vercel (Preview and Production). Without it the pages say how to reach us instead.
export function contactEmail(): string | null {
  const value = process.env.CONTACT_EMAIL?.trim();
  return value && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : null;
}

export const LEGAL_UPDATED = "22 November 2026";
export const LEGAL_UPDATED_ZH = "2026 年 11 月 22 日";
