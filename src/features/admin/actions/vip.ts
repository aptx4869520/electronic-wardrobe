"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/features/admin/admin-access";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { VIP } from "@/features/credits/pricing";
import { grantVip, revokeVip, type VipTerms } from "@/features/credits/vip-grants";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import type { SqlTransaction } from "@/lib/server/database/transaction";

// Giving and taking back VIP (ADR 0110). Every call checks again that the signed-in member is an
// administrator; the page hiding the controls proves nothing.
export type VipActionResult = { readonly ok: boolean };

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const within = (value: unknown, min: number, max: number): value is number => Number.isInteger(value) && Number(value) >= min && Number(value) <= max;

function termsFrom(value: unknown): VipTerms | null {
  if (typeof value !== "object" || value === null) return null;
  const { days, feePercent, monthlyCapNtd, note } = value as Record<string, unknown>;
  if (days !== null && !within(days, 1, VIP.maxDays)) return null;
  if (!within(feePercent, 0, VIP.maxFeePercent) || !within(monthlyCapNtd, 1, VIP.maxCapNtd)) return null;
  if (typeof note !== "string" || note.trim().length > VIP.maxNote) return null;
  return { days, feePercent, monthlyCapNtd, note: note.trim() };
}

async function asAdmin(memberId: unknown, act: (transaction: SqlTransaction, memberId: string, adminId: string) => Promise<boolean>): Promise<VipActionResult> {
  if (typeof memberId !== "string" || !ID_PATTERN.test(memberId)) return { ok: false };
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated" || !isAdmin(session.viewer)) return { ok: false };
  try {
    const ok = await runPostgresTransaction((transaction) => act(transaction, memberId, session.context.appUserId));
    if (ok) revalidatePath("/profile");
    return { ok };
  } catch (error) {
    console.error("VIP could not be changed:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false };
  }
}

export async function giveVip(memberId: unknown, terms: unknown): Promise<VipActionResult> {
  const valid = termsFrom(terms);
  if (!valid) return { ok: false };
  return asAdmin(memberId, (transaction, member, admin) => grantVip(transaction, member, valid, admin, new Date()));
}

export async function takeVipBack(memberId: unknown): Promise<VipActionResult> {
  return asAdmin(memberId, (transaction, member, admin) => revokeVip(transaction, member, admin, new Date()));
}
