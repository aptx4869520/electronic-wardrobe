import { SHOWN_CURRENCIES } from "@/features/payments/local-prices";

// Prices of the member's own pieces and wishes (owner, 2026-11-23): written and shown in the currency
// they chose in Settings, in whole units. Nothing is converted: a price is what they wrote.

export const DEFAULT_CURRENCY = "TWD";
export const PRICE_CURRENCIES = SHOWN_CURRENCIES;
export const isPriceCurrency = (value: unknown): value is string =>
  typeof value === "string" && PRICE_CURRENCIES.includes(value);

// "US$120", "¥12,000", "€90": symbols that keep the dollars told apart.
const SYMBOL_LOCALE = "en-HK";
const formats = new Map<string, Intl.NumberFormat>();
function formatOf(currency: string): Intl.NumberFormat {
  let format = formats.get(currency);
  if (!format) {
    format = new Intl.NumberFormat(SYMBOL_LOCALE, {
      style: "currency", currency, currencyDisplay: "symbol", maximumFractionDigits: 0, minimumFractionDigits: 0,
    });
    formats.set(currency, format);
  }
  return format;
}

export function formatMoney(value: number, currency: string = DEFAULT_CURRENCY): string {
  // New Taiwan dollars keep the site's long-standing "NT$" whatever a locale calls them.
  if (currency === "TWD") return `NT$${Math.round(value).toLocaleString("en-US")}`;
  return formatOf(currency).format(Math.round(value));
}

// The symbol alone, for a price field's label: "NT$", "US$", "¥".
export function currencySymbol(currency: string = DEFAULT_CURRENCY): string {
  if (currency === "TWD") return "NT$";
  return formatOf(currency).formatToParts(0).find((part) => part.type === "currency")?.value ?? currency;
}

// "US Dollar (US$)" for the Settings list, or "美元（US$）" on the Chinese site.
export function currencyLabel(currency: string, locale: string = "en"): string {
  let name = currency;
  try {
    name = new Intl.DisplayNames([locale], { type: "currency" }).of(currency) ?? currency;
  } catch {
    // An engine without DisplayNames: the code alone.
  }
  return locale.startsWith("zh") ? `${name}（${currencySymbol(currency)}）` : `${name} (${currencySymbol(currency)})`;
}
