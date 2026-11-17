// Prices shown in the visitor's own currency (ADR 0082 addendum). ECPay charges New Taiwan dollars
// only, so another currency is an approximation, always shown next to the NT$ that is charged.
// Rates are fixed here, not fetched, so the page never waits on or fails with a rate service.
// Source: open.er-api.com, 1 TWD in each currency, published 2026-11-17 00:02 UTC. Update them every
// few months (or when a currency moves noticeably).
export const RATES_AS_OF = "2026-11-17";
const RATE_FROM_TWD: Readonly<Record<string, number>> = {
  USD: 0.03032, EUR: 0.027568, JPY: 4.841208, KRW: 40.49657, HKD: 0.238105, CNY: 0.2028,
  SGD: 0.039109, MYR: 0.12422, GBP: 0.022999, AUD: 0.044981, CAD: 0.043369, THB: 1.028177,
  PHP: 1.937785, VND: 780.938436, IDR: 554.26193, MOP: 0.245242, NZD: 0.055095, CHF: 0.025475,
  INR: 2.850031,
};

const EURO = ["AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES"];
const CURRENCY_OF: Readonly<Record<string, string>> = {
  TW: "TWD", US: "USD", JP: "JPY", KR: "KRW", HK: "HKD", CN: "CNY", SG: "SGD", MY: "MYR", GB: "GBP",
  AU: "AUD", CA: "CAD", TH: "THB", PH: "PHP", VN: "VND", ID: "IDR", MO: "MOP", NZ: "NZD", CH: "CHF",
  LI: "CHF", IN: "INR", ...Object.fromEntries(EURO.map((country) => [country, "EUR"])),
};

export interface LocalCurrency {
  readonly code: string;
  // How many of it one NT$ is.
  readonly rate: number;
}

// The currency to show for a two-letter country code (Vercel's x-vercel-ip-country): null for Taiwan,
// an unknown place (local development) or a bad code, which show NT$ alone; US dollars for a country
// whose currency is not listed.
export function localCurrencyFor(country: string | null | undefined): LocalCurrency | null {
  const code = country?.trim().toUpperCase();
  if (!code || !/^[A-Z]{2}$/.test(code)) return null;
  const currency = CURRENCY_OF[code] ?? "USD";
  if (currency === "TWD") return null;
  const rate = RATE_FROM_TWD[currency];
  return rate ? { code: currency, rate } : null;
}

// "≈ US$6.03", "≈ ¥963": whole units for currencies that have no cents in everyday prices.
export function formatLocal(ntd: number, currency: LocalCurrency): string {
  const amount = ntd * currency.rate;
  const whole = ["JPY", "KRW", "VND", "IDR"].includes(currency.code) || amount >= 1000;
  return `≈ ${new Intl.NumberFormat("en", {
    style: "currency",
    currency: currency.code,
    currencyDisplay: "symbol",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(amount)}`;
}

export const formatNtd = (ntd: number) =>
  `NT$${ntd.toLocaleString("en-US", { maximumFractionDigits: 1 })}`;
