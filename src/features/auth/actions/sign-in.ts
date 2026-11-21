"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { alreadyRegisteredEmail } from "@/features/auth/already-registered-email";
import { getVerifiedSession } from "@/features/auth/verified-session";
import { welcomeNewAccount } from "@/features/samples/server/welcome-new-account";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { readEmailConfig, sendEmail } from "@/lib/server/email/resend";
import { providerProfileOf } from "@/lib/supabase-auth/admin";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HOUR_MS = 60 * 60 * 1000;

// Option B (ADR 0094): the sign-up page asked to make an account and Supabase said the address already
// has one. Its owner gets a mail saying so and how to sign in, at most once an hour (Resend keeps one
// mail per idempotency key). The answer is the same whatever happens, so this cannot be used to learn
// whether an address is a member.
export async function notifyExistingAccount(email: unknown): Promise<{ readonly ok: true }> {
  if (typeof email !== "string" || email.length > 254 || !EMAIL_PATTERN.test(email.trim())) return { ok: true };
  const address = email.trim().toLowerCase();
  try {
    const config = readEmailConfig();
    if (!config) return { ok: true };
    const found = await runPostgresTransaction((transaction) => transaction.query<{ providers: string[] }>(
      `select coalesce(array_agg(i.provider) filter (where i.provider is not null), '{}') as providers
         from auth.users u
         left join auth.identities i on i.user_id = u.id
        where lower(u.email) = $1 and u.deleted_at is null
        group by u.id
        limit 1`,
      [address],
    ));
    const account = found.rows[0];
    if (!account) return { ok: true };
    const origin = process.env.SITE_URL?.trim() || (await headers()).get("origin") || "";
    const mail = alreadyRegisteredEmail(account.providers, { signInUrl: `${origin}/login` });
    const hour = Math.floor(Date.now() / HOUR_MS);
    const key = `already-registered/${createHash("sha256").update(address).digest("hex")}/${hour}`;
    const result = await sendEmail({ to: address, ...mail, idempotencyKey: key }, config);
    if (!result.ok) console.warn("Already-registered mail not sent:", result.status, result.message);
  } catch (error) {
    console.warn("Already-registered mail failed:", (error as Error)?.name, (error as Error)?.message);
  }
  return { ok: true };
}

// After a password sign-in: a member whose address was confirmed in another browser never passed
// /auth/callback, so their account and sample pieces are made here instead (ADR 0044).
export async function finishSignIn(): Promise<void> {
  const session = await getVerifiedSession();
  if (session.kind !== "authenticated") return;
  const userId = session.providerSubject;
  await welcomeNewAccount({
    provider: "supabase",
    providerSubject: userId,
    displayName: null,
    avatarUrl: null,
    loadProfile: () => providerProfileOf(userId),
  });
}
