"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { MAX_PURCHASE_PRICE } from "@/features/garments/constants";
import { purchaseDate } from "@/features/garments/purchase-date";
import {
  ARCHIVE_REASONS,
  SOLD_CHANNELS,
  type ArchiveReason,
  type GarmentArchive,
  type SoldChannel,
} from "@/features/garments/repositories/current-member-garment-repository";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { archiveAllowed } from "@/features/garments/server/archive-access";
import { getMessages } from "@/i18n/server";
import { runPostgresTransaction } from "@/lib/server/database/postgres";

// The archive (owner, 2026-11-26): moving a piece out of the wardrobe and back. Plus and Pro only; the
// member and their pass come from the verified session, the client sends only the piece and details.

export type ArchiveActionResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

const GARMENT_ID = /^garment_[0-9a-f-]{36}$/;
const MAX_NOTE = 300;

// The details as sent, checked; null when any part is not valid.
function archiveOf(value: unknown): GarmentArchive | null {
  const draft = (value ?? {}) as Record<string, unknown>;
  if (!ARCHIVE_REASONS.includes(draft.reason as ArchiveReason)) return null;
  const reason = draft.reason as ArchiveReason;
  const on = purchaseDate(draft.on);
  if (!on) return null;
  const sold = reason === "sold";
  let soldPrice: number | null = null;
  if (sold && draft.soldPrice !== undefined && draft.soldPrice !== null && draft.soldPrice !== "") {
    const price = Number(draft.soldPrice);
    if (!Number.isInteger(price) || price < 0 || price > MAX_PURCHASE_PRICE) return null;
    soldPrice = price;
  }
  let soldChannel: SoldChannel | null = null;
  if (sold && draft.soldChannel) {
    if (!SOLD_CHANNELS.includes(draft.soldChannel as SoldChannel)) return null;
    soldChannel = draft.soldChannel as SoldChannel;
  }
  if (draft.note !== undefined && draft.note !== null && (typeof draft.note !== "string" || draft.note.length > MAX_NOTE)) return null;
  const note = typeof draft.note === "string" ? draft.note.trim() || null : null;
  return { reason, on, soldPrice, soldChannel, note };
}

async function asArchiver(): Promise<{ readonly context: AuthorizedPersonalWorkspaceContext } | ArchiveActionResult> {
  const t = (await getMessages()).closet.archive;
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return { ok: false, message: t.signIn };
  const allowed = await archiveAllowed(session.context.workspaceId, session.viewer).catch(() => false);
  if (!allowed) return { ok: false, message: t.plusOnly };
  return { context: session.context };
}

function refresh() {
  revalidatePath("/closet");
  revalidatePath("/outfits");
  revalidatePath("/model");
  revalidatePath("/calendar");
  revalidatePath("/profile");
}

// Moves a piece into the archive, or changes the details of one already there.
export async function archiveGarment(garmentId: unknown, details: unknown): Promise<ArchiveActionResult> {
  const t = (await getMessages()).closet.archive;
  if (typeof garmentId !== "string" || !GARMENT_ID.test(garmentId)) return { ok: false, message: t.notFound };
  const archive = archiveOf(details);
  if (!archive) return { ok: false, message: t.invalid };
  const member = await asArchiver();
  if ("ok" in member) return member;
  try {
    const saved = await createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, member.context).archive(garmentId, archive);
    if (!saved) return { ok: false, message: t.notFound };
  } catch {
    return { ok: false, message: t.unavailable };
  }
  refresh();
  return { ok: true };
}

// Moves an archived piece back into the wardrobe.
export async function unarchiveGarment(garmentId: unknown): Promise<ArchiveActionResult> {
  const t = (await getMessages()).closet.archive;
  if (typeof garmentId !== "string" || !GARMENT_ID.test(garmentId)) return { ok: false, message: t.notFound };
  const member = await asArchiver();
  if ("ok" in member) return member;
  try {
    const moved = await createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, member.context).unarchive(garmentId);
    if (!moved) return { ok: false, message: t.notFound };
  } catch {
    return { ok: false, message: t.unavailable };
  }
  refresh();
  return { ok: true };
}
