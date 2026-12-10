import "server-only";
import { hasPaidForPass } from "@/features/credits/credit-ledger";
import { headers } from "next/headers";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresPointsReader, type PointEntry } from "@/features/credits/credit-ledger";
import { readLiveVip, vipSpentThisMonth } from "@/features/credits/vip-grants";
import { PASSES, passOf, type PassTier, type PlanProduct } from "@/features/credits/pricing";
import { localCurrencyFor, localCurrencyOf, type LocalCurrency } from "@/features/payments/local-prices";
import { createPostgresMemberPreferences } from "@/features/preferences/server/member-preferences";
import { paymentsConfigured } from "@/features/payments/server/payment-service-for";
import { limitsFor } from "@/features/try-on/services/try-on-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { readEcpayConfig } from "@/lib/server/payments/ecpay";
import { getLocale } from "@/i18n/server";
import type { Locale } from "@/i18n/locales";

// What the Plans page shows (ADR 0082), dates already written out in Taiwan's time so the server's
// and the browser's text match.

export interface PlanEntryView {
  readonly key: string;
  readonly label: string;
  // A try-on spend's own kind (ADR 0103): look videos and changed scenes share the try-ons' "tryon:"
  // reference, so it is read from the job's key.
  readonly kind?: "video" | "scene" | "photo-tool";
  readonly delta: number;
  readonly date: string;
}

export interface MemberPlansView {
  readonly balance: number;
  readonly planPoints: number;
  readonly paidPoints: number;
  // renews: a 定期定額 plan of ADR 0082; daysLeft: whole days until a prepaid plan ends (ADR 0084).
  readonly plan: {
    readonly product: PlanProduct;
    readonly tier: PassTier;
    // The pass's points each month (ADR 0099): plan points are filled up to this.
    readonly allowance: number;
    readonly name: string;
    readonly renews: boolean;
    readonly until: string;
    readonly daysLeft: number;
  } | null;
  readonly recent: readonly PlanEntryView[];
  // A member the owner lets try on freely: nothing is charged.
  readonly free: boolean;
  // VIP until a date (ADR 0110): packs give more points, up to `leftNtd` more this month.
  readonly vip: { readonly feePercent: number; readonly until: string; readonly leftNtd: number } | null;
  // Never paid for a pass: the Standard month is at the first-month price (ADR 0102).
  readonly firstPass: boolean;
}

export interface PlansPageData {
  readonly member: MemberPlansView | null;
  readonly signedIn: boolean;
  readonly payments: "on" | "test" | "off";
  // The visitor's currency, from the country Vercel finds for their address; null shows NT$ alone.
  readonly currency: LocalCurrency | null;
}

const day = (at: Date, locale: Locale) => new Intl.DateTimeFormat(locale === "zh-TW" ? "zh-TW" : "en-GB", { timeZone: "Asia/Taipei", day: "numeric", month: "short", year: "numeric" }).format(at);

const spendLabel = (reference: string) =>
  reference.startsWith("upload:") ? "Photo upload"
    : reference.startsWith("touchup:") ? "Touch up"
      : reference.startsWith("character:") ? "Pixel character"
        : reference.startsWith("ai-pick:") ? "AI outfit pick"
        : "Try-on";

function labelOf(entry: PointEntry): string {
  switch (entry.reason) {
    case "signup_grant": return "Welcome points";
    case "monthly_grant": return "Free points this month";
    case "subscription_grant": return "Pass points this month";
    case "purchase": return "Points bought";
    case "adjustment": return "Adjusted";
    case "refund": return `${spendLabel(entry.reference)} given back`;
    case "spend": return spendLabel(entry.reference);
    case "referral_bonus": return "Referral code bonus";
  }
}

// Which try-on spends were look videos or changed scenes, from their jobs' keys. A read that fails leaves
// them as try-ons.
async function withKinds(entries: readonly PlanEntryView[], workspaceId: string): Promise<readonly PlanEntryView[]> {
  const ids = [...new Set(entries.flatMap((entry) => /^(?:spend|refund):tryon:(tryon_[0-9a-f-]{36})/.exec(entry.key)?.[1] ?? []))];
  if (!ids.length) return entries;
  const kinds = await runPostgresTransaction((transaction) => transaction.query<{ id: string; look_key: string }>(
    "select id, look_key from public.try_on_looks where workspace_id = $1 and id = any($2::text[])",
    [workspaceId, ids],
  )).then((result) => new Map(result.rows.map((row) => [row.id, row.look_key.startsWith("video1|") ? "video" as const : row.look_key.startsWith("scene1|") ? "scene" as const : row.look_key.startsWith("photo-tool1|") ? "photo-tool" as const : null])))
    .catch(() => new Map<string, "video" | "scene" | "photo-tool" | null>());
  return entries.map((entry) => {
    const kind = kinds.get(/tryon:(tryon_[0-9a-f-]{36})/.exec(entry.key)?.[1] ?? "");
    return kind ? { ...entry, kind } : entry;
  });
}

export async function loadPlansPage(): Promise<PlansPageData> {
  const config = readEcpayConfig();
  const payments = !paymentsConfigured() ? "off" : config?.stage ? "test" : "on";
  const byCountry = localCurrencyFor((await headers()).get("x-vercel-ip-country"));
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { member: null, signedIn: false, payments, currency: byCountry };
  const locale = await getLocale();
  // A member who chose a currency in Settings (owner, 2026-11-23) sees the approximation in it; NT$
  // chosen shows NT$ alone. Without a choice, their country decides as for visitors.
  const chosen = await createPostgresMemberPreferences(runPostgresTransaction, session.context.workspaceId).read()
    .then((preferences) => preferences.currency)
    .catch(() => null);
  const currency = chosen ? localCurrencyOf(chosen) : byCountry;
  try {
    const summary = await createPostgresPointsReader(runPostgresTransaction, session.context.workspaceId).summary(12);
    const subscription = summary.subscription;
    const free = !limitsFor(session.viewer).charge;
    const now = new Date();
    const vip = free ? null : await runPostgresTransaction(async (transaction) => {
      const grant = await readLiveVip(transaction, session.context.workspaceId, now);
      return grant && { grant, spent: await vipSpentThisMonth(transaction, session.context.workspaceId, now) };
    });
    return {
      signedIn: true,
      payments,
      currency,
      member: {
        balance: summary.balance.total,
        planPoints: summary.balance.plan,
        paidPoints: summary.balance.paid,
        plan: subscription
          ? {
            product: subscription.plan,
            tier: passOf(subscription.plan),
            allowance: PASSES[passOf(subscription.plan)].points,
            name: locale === "zh-TW" ? `${PASSES[passOf(subscription.plan)].name} 月票` : `${PASSES[passOf(subscription.plan)].name} pass`,
            renews: subscription.status === "active",
            until: day(subscription.currentPeriodEnd, locale),
            daysLeft: Math.max(0, Math.ceil((subscription.currentPeriodEnd.getTime() - Date.now()) / 86_400_000)),
          }
          : null,
        recent: await withKinds(summary.recent.map((entry) => ({
          key: `${entry.reason}:${entry.reference}`, label: labelOf(entry), delta: entry.delta, date: day(entry.createdAt, locale),
        })), session.context.workspaceId),
        free,
        vip: vip && { feePercent: vip.grant.feePercent, until: day(vip.grant.endsAt, locale), leftNtd: Math.max(0, vip.grant.monthlyCapNtd - vip.spent) },
        firstPass: !(await runPostgresTransaction((transaction) => hasPaidForPass(transaction, session.context.workspaceId))),
      },
    };
  } catch (error) {
    console.warn("Points could not be read:", (error as Error)?.name, (error as Error)?.message);
    return { member: null, signedIn: true, payments, currency };
  }
}
