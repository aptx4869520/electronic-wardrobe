import "server-only";
import { createClient } from "@supabase/supabase-js";
import { profileFromIdentities } from "@/features/auth/provider-profile";

// Supabase Auth with the server's secret key (ADR 0094): looks members up by id. Never sent to the
// browser. Uses the same SUPABASE_URL and key as storage.
function adminClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

// The name and picture a new account starts with; nothing when Supabase cannot be asked.
export async function providerProfileOf(userId: string) {
  const client = adminClient();
  if (!client) return { displayName: null, avatarUrl: null };
  const { data, error } = await client.auth.admin.getUserById(userId);
  if (error || !data.user) return { displayName: null, avatarUrl: null };
  return profileFromIdentities(data.user.identities);
}

// The referral code given with an email sign-up (ADR 0110), as typed by the member: check it before use.
export async function referralCodeOf(userId: string): Promise<unknown> {
  const client = adminClient();
  if (!client) return null;
  const { data, error } = await client.auth.admin.getUserById(userId);
  return error ? null : data.user?.user_metadata?.referral_code ?? null;
}

// The member's address, only once Supabase has confirmed they own it (receipts, ADR 0085).
export async function confirmedEmailOf(userId: string): Promise<string | null> {
  const client = adminClient();
  if (!client) return null;
  const { data, error } = await client.auth.admin.getUserById(userId);
  if (error || !data.user?.email || !data.user.email_confirmed_at) return null;
  return data.user.email;
}
