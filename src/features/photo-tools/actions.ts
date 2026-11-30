"use server";
import { revalidatePath } from "next/cache";
import { photoToolsForMember } from "./server";
import type { ToolResult } from "./options";
const ID = /^tryon_[0-9a-f-]{36}$/;
export async function photoToolAllowance() {
  try { const member = await photoToolsForMember(); return member ? { allowed: member.allowed, charged: member.charged } : null; }
  catch { return null; }
}
export async function startPhotoTool(sourceId: unknown, request: unknown): Promise<ToolResult> {
  if (sourceId !== null && (typeof sourceId !== "string" || !ID.test(sourceId))) return { status: "no-photo" };
  try {
    const member = await photoToolsForMember();
    const result = member ? await member.service.start(sourceId, request) : { status: "unavailable" as const };
    if (result.status === "ready") revalidatePath("/photos");
    return result;
  } catch { return { status: "unavailable" }; }
}
export async function advancePhotoTool(id: unknown): Promise<ToolResult | null> {
  if (typeof id !== "string" || !ID.test(id)) return null;
  try {
    const member = await photoToolsForMember(); const result = member ? await member.service.advance(id) : null;
    if (result?.status === "ready") revalidatePath("/photos");
    return result;
  } catch { return null; }
}

// Resume pending jobs from the private library even after leaving Model or using another device.
export async function advancePendingPhotoTools(): Promise<{ readonly pending: number; readonly changed: boolean }> {
  try {
    const member = await photoToolsForMember(); if (!member) return { pending: 0, changed: false };
    const rows = await member.service.pending();
    const results = await Promise.all(rows.map(row => member.service.advance(row.id)));
    const pending = results.filter(r => !r || r.status === "processing").length;
    if (pending < rows.length) revalidatePath("/photos");
    return { pending, changed: pending < rows.length };
  } catch { return { pending: 1, changed: false }; }
}
