"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import { currencySymbol, DEFAULT_CURRENCY, formatMoney } from "@/features/preferences/money";

// The wardrobe's currency (owner, 2026-11-23), given by the page that shows its prices. Outside a
// PriceScope prices read as New Taiwan dollars, as they always did.
const CurrencyContext = createContext(DEFAULT_CURRENCY);

export function PriceScope({ currency, children }: { readonly currency: string; readonly children: ReactNode }) {
  return <CurrencyContext.Provider value={currency}>{children}</CurrencyContext.Provider>;
}

export const useCurrency = () => useContext(CurrencyContext);

// (value) => "US$120" in the wardrobe's currency.
export function usePrice(): (value: number) => string {
  const currency = useContext(CurrencyContext);
  return useCallback((value: number) => formatMoney(value, currency), [currency]);
}

export function useCurrencySymbol(): string {
  return currencySymbol(useContext(CurrencyContext));
}
