import "server-only";
import { createClient } from "@supabase/supabase-js";
import { isAdmin } from "@/features/admin/admin-access";
import { joinMembers, type AuthAccount, type MemberRow, type SiteAccount } from "@/features/admin/members";
import { limitsFor } from "@/features/try-on/services/try-on-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// Every member, for an administrator only (ADR 0097). The check is made here, on the server, so the
// list cannot be had by calling this without being one; the page hides the section as well.
export type MembersResult =
  | { readonly kind: "ok"; readonly members: readonly MemberRow[] }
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

// Each Ordrobe account by its Supabase user id: name, picture, own pieces (samples left out) and points.
async function siteAccounts(): Promise<SiteAccount[]> {
  const result = await runPostgresTransaction((transaction) => transaction.query<{
    auth_id: string;
    app_user_id: string;
    display_name: string;
    avatar_url: string | null;
    pieces: string;
    points: string;
  }>(
    `select ai.provider_subject as auth_id, u.id as app_user_id, u.display_name, u.avatar_url,
            (select count(*) from public.garments g where g.workspace_id = w.id and not g.is_sample and g.archived_at is null) as pieces,
            (select coalesce(sum(c.delta), 0) from public.credit_entries c where c.workspace_id = w.id) as points
       from public.auth_identities ai
       join public.app_users u on u.id = ai.app_user_id
       left join public.workspaces w on w.created_by_app_user_id = u.id and w.kind = 'personal'
      where ai.provider = 'supabase'`,
  ));
  return result.rows.map((row) => ({
    authId: row.auth_id,
    appUserId: row.app_user_id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    pieces: Number(row.pieces),
    points: Number(row.points),
  }));
}

export async function listMembers(viewer: { readonly email?: string | null; readonly emailVerified?: boolean }): Promise<MembersResult> {
  if (!isAdmin(viewer)) return { kind: "forbidden" };
  try {
    const [accounts, sites] = await Promise.all([authAccounts(), siteAccounts()]);
    if (!accounts) return { kind: "unavailable" };
    // A member on the no-charge list counts as confirmed here: the list only ever names real addresses.
    const unlimited = (email: string | null) => !limitsFor({ email, emailVerified: true }).charge;
    return { kind: "ok", members: joinMembers(accounts, sites, unlimited) };
  } catch (error) {
    console.error("Members list unavailable:", (error as Error)?.name, (error as Error)?.message);
    return { kind: "unavailable" };
  }
}
