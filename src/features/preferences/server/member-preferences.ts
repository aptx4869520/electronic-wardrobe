import "server-only";
import { headers } from "next/headers";
import { currencyOfCountry } from "@/features/payments/local-prices";
import { DEFAULT_CURRENCY, isPriceCurrency } from "@/features/preferences/money";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import type { TransactionRunner } from "@/lib/server/database/transaction";

// The member's own preferences (owner, 2026-11-23), on their personal workspace: the currency their
// prices are in, and the place the day's weather is for (null: where they are).

export interface MemberPreferences {
  // Null until they choose one.
  readonly currency: string | null;
  readonly weatherPlace: string | null;
}

export function createPostgresMemberPreferences(runTransaction: TransactionRunner, workspaceId: string) {
  return {
    async read(): Promise<MemberPreferences> {
      return runTransaction(async (transaction) => {
        const result = await transaction.query<{ currency: string | null; weather_place: string | null }>(
          "select currency, weather_place from public.workspaces where id = $1",
          [workspaceId],
        );
        const row = result.rows[0];
        return { currency: row?.currency ?? null, weatherPlace: row?.weather_place ?? null };
      });
    },

    async setCurrency(currency: string): Promise<void> {
      await runTransaction((transaction) => transaction.query(
        "update public.workspaces set currency = $2, updated_at = now() where id = $1",
        [workspaceId, currency],
      ));
    },

    async setWeatherPlace(place: string | null): Promise<void> {
      await runTransaction((transaction) => transaction.query(
        "update public.workspaces set weather_place = $2, updated_at = now() where id = $1",
        [workspaceId, place],
      ));
    },
  };
}

// The visitor's country's currency (Vercel's x-vercel-ip-country), or New Taiwan dollars.
export async function countryCurrency(): Promise<string> {
  const guess = currencyOfCountry((await headers()).get("x-vercel-ip-country"));
  return isPriceCurrency(guess) ? guess : DEFAULT_CURRENCY;
}

// The currency a member's prices are shown in: their choice, else their country's, else NT$.
// Preferences that cannot be read fall back the same way rather than failing the page.
export async function memberCurrency(workspaceId: string): Promise<string> {
  const chosen = await createPostgresMemberPreferences(runPostgresTransaction, workspaceId).read()
    .then((preferences) => preferences.currency)
    .catch(() => null);
  return isPriceCurrency(chosen) ? chosen : countryCurrency();
}
