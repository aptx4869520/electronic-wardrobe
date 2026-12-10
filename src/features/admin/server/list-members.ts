import "server-only";
import { createClient } from "@supabase/supabase-js";
import { isAdmin } from "@/features/admin/admin-access";
import { joinMembers, type AuthAccount, type MemberRow, type SiteAccount } from "@/features/admin/members";
import { limitsFor } from "@/features/try-on/services/try-on-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// Every member, for an administrator only (ADR 0097). The check is made here, on the server, so the
// list cannot be had by calling this without being one; the page hides the section as well.
export type MembersResult =
  | { readonly kind: "ok"; readonly members: readonly MemberRow[]; readonly readAt: string }
  | { readonly kind: "forbidden" }
  | { readonly kind: "unavailable" };

const PAGE_SIZE = 1000;
// Enough for a small site; past this the list says it is cut short rather than loading for ever.
const MAX_PAGES = 10;

async function authAccounts(): Promise<AuthAccount[] | null> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const accounts: AuthAccount[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: PAGE_SIZE });
    if (error) return null;
    for (const user of data.users) {
      const providers = Array.isArray(user.app_metadata?.providers) ? user.app_metadata.providers : [];
      accounts.push({
        id: user.id,
        email: user.email ?? null,
        createdAt: user.created_at,
        lastSignInAt: user.last_sign_in_at ?? null,
        providers: providers.filter((value: unknown): value is string => typeof value === "string"),
      });
    }
    if (data.users.length < PAGE_SIZE) break;
  }
  return accounts;
}

const DAY_MS = 86_400_000;

// Each Ordrobe account by its Supabase user id: name, picture, own pieces (samples left out), points, VIP
// and whose referral code it came in with (ADR 0110).
async function siteAccounts(now: Date): Promise<SiteAccount[]> {
  const result = await runPostgresTransaction((transaction) => transaction.query<{
    auth_id: string;
    app_user_id: string;
    display_name: string;
    avatar_url: string | null;
    pieces: string;
    points: string;
    vip_starts_at: Date | null;
    vip_ends_at: Date | null;
    vip_fee: number | null;
    vip_cap: number | null;
    vip_note: string | null;
    vip_spent: string;
    referral_code: string | null;
    referrer_id: string | null;
    referrer_name: string | null;
  }>(
    `select ai.provider_subject as auth_id, u.id as app_user_id, u.display_name, u.avatar_url,
            (select count(*) from public.garments g where g.workspace_id = w.id and not g.is_sample and g.archived_at is null) as pieces,
            (select coalesce(sum(c.delta), 0) from public.credit_entries c where c.workspace_id = w.id) as points,
            v.starts_at as vip_starts_at, v.ends_at as vip_ends_at, v.fee_percent as vip_fee, v.monthly_cap_ntd as vip_cap, v.note as vip_note,
            (select coalesce(sum(p.amount_ntd), 0) from public.payments p
              where p.workspace_id = w.id and p.status = 'paid' and p.vip_grant_id is not null
                and p.paid_at >= date_trunc('month', $1::timestamptz at time zone 'Asia/Taipei') at time zone 'Asia/Taipei') as vip_spent,
            r.code as referral_code, r.referrer_app_user_id as referrer_id, ru.display_name as referrer_name
       from public.auth_identities ai
       join public.app_users u on u.id = ai.app_user_id
       left join public.workspaces w on w.created_by_app_user_id = u.id and w.kind = 'personal'
       left join public.vip_grants v on v.workspace_id = w.id and v.revoked_at is null and v.starts_at <= $1 and v.ends_at > $1
       left join public.referrals r on r.referee_app_user_id = u.id
       left join public.app_users ru on ru.id = r.referrer_app_user_id
      where ai.provider = 'supabase'`,
    [now],
  ));
  return result.rows.map((row) => ({
    authId: row.auth_id,
    appUserId: row.app_user_id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    pieces: Number(row.pieces),
    points: Number(row.points),
    vip: row.vip_starts_at && row.vip_ends_at && row.vip_fee !== null && row.vip_cap !== null
      ? {
        endsAt: row.vip_ends_at.toISOString(),
        daysLeft: Math.ceil((row.vip_ends_at.getTime() - now.getTime()) / DAY_MS),
        totalDays: Math.max(1, Math.round((row.vip_ends_at.getTime() - row.vip_starts_at.getTime()) / DAY_MS)),
        feePercent: row.vip_fee,
        monthlyCapNtd: row.vip_cap,
        spentNtd: Number(row.vip_spent),
        note: row.vip_note ?? "",
      }
      : null,
    referredBy: row.referral_code ? { appUserId: row.referrer_id, name: row.referrer_name, code: row.referral_code } : null,
  }));
}

export async function listMembers(viewer: { readonly email?: string | null; readonly emailVerified?: boolean }): Promise<MembersResult> {
  if (!isAdmin(viewer)) return { kind: "forbidden" };
  const now = new Date();
  try {
    const [accounts, sites] = await Promise.all([authAccounts(), siteAccounts(now)]);
    if (!accounts) return { kind: "unavailable" };
    // A member on the no-charge list counts as confirmed here: the list only ever names real addresses.
    const unlimited = (email: string | null) => !limitsFor({ email, emailVerified: true }).charge;
    return { kind: "ok", members: joinMembers(accounts, sites, unlimited), readAt: now.toISOString() };
  } catch (error) {
    console.error("Members list unavailable:", (error as Error)?.name, (error as Error)?.message);
    return { kind: "unavailable" };
  }
}
