import { createHmac } from "node:crypto";
import type { TransactionRunner } from "@/lib/server/database/transaction";

// How many new accounts one network address may create (ADR 0051). Generous on purpose: a class or
// an office shares one address, and the limit is there to stop scripted sign-ups, not people.
export const SIGN_UP_LIMITS = { perHour: 30, perDay: 100 } as const;

export type SignUpAdmission = "member" | "admitted" | "limited";

interface Limits {
  readonly perHour: number;
  readonly perDay: number;
}

// The visitor's address as Vercel reports it (x-real-ip, else the first x-forwarded-for entry).
// Null where nothing says (local development), and then no limit applies.
export function clientAddress(headers: Headers): string | null {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || null;
}

// Addresses are kept only as a keyed hash, so the table cannot be read back into addresses.
export function hashAddress(address: string, secret: string): string {
  return createHmac("sha256", secret).update(address).digest("hex");
}

// Decides whether this sign-in may go on. Someone who already has an account always may. For a new
// one, the address's recent sign-ups are counted (one at a time per address, so two at once cannot
// both slip under the limit) and, if under the limit, this one is recorded.
export async function admitSignUp(
  run: TransactionRunner,
  input: { readonly provider: string; readonly providerSubject: string; readonly addressHash: string | null },
  limits: Limits = SIGN_UP_LIMITS,
): Promise<SignUpAdmission> {
  return run(async (transaction) => {
    const existing = await transaction.query(
      "select 1 from public.auth_identities where provider = $1 and provider_subject = $2",
      [input.provider, input.providerSubject],
    );
    if (existing.rowCount) return "member";
    if (!input.addressHash) return "admitted";

    await transaction.query("select pg_advisory_xact_lock(hashtext($1))", [`sign-up:${input.addressHash}`]);
    await transaction.query("delete from public.sign_up_events where created_at < now() - interval '1 day'");
    const counts = await transaction.query<{ hour: string; day: string }>(
      `select count(*) filter (where created_at > now() - interval '1 hour') as hour,
              count(*) as day
         from public.sign_up_events
        where address_hash = $1`,
      [input.addressHash],
    );
    const { hour, day } = counts.rows[0] ?? { hour: "0", day: "0" };
    if (Number(hour) >= limits.perHour || Number(day) >= limits.perDay) return "limited";

    await transaction.query("insert into public.sign_up_events (address_hash) values ($1)", [input.addressHash]);
    return "admitted";
  });
}
