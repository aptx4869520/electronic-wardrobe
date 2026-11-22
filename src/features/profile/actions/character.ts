"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { isCharacterStyle } from "@/features/profile/character-style";
import { memberCharacterFor } from "@/features/profile/server/member-character-for";
import { MAX_CHARACTER_UPLOAD_BYTES, type CharacterView, type MemberCharacterService } from "@/features/profile/services/member-character";
import { limitsFor } from "@/features/try-on/services/try-on-service";

export type CharacterResult = CharacterView | { readonly status: "unavailable" } | { readonly status: "consent-needed" };

async function service() {
  const session = await getPersonalWorkspaceSession();
  return session.kind === "authenticated" ? memberCharacterFor(session.context, { charge: limitsFor(session.viewer).charge }) : null;
}

const isToken = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length < 4096;

// Makes the member's pixel character from a photo (ADR 0092): start, then ask again until ready.
export async function startCharacter(form: FormData): Promise<CharacterResult> {
  if (form.get("consent") !== "yes") return { status: "consent-needed" };
  const file = form.get("photo");
  if (!(file instanceof Blob) || file.size === 0 || file.size > MAX_CHARACTER_UPLOAD_BYTES) return { status: "not-a-photo" };
  const style = form.get("style");
  if (!isCharacterStyle(style)) return { status: "unavailable" };
  const character = await service();
  if (!character) return { status: "unavailable" };
  try {
    return await character.start(new Uint8Array(await file.arrayBuffer()), style);
  } catch (error) {
    console.warn("Character could not start:", (error as Error)?.message);
    return { status: "unavailable" };
  }
}

export async function advanceCharacter(token: unknown): Promise<CharacterResult> {
  if (!isToken(token)) return { status: "not-found" };
  const character = await service();
  if (!character) return { status: "unavailable" };
  try {
    const view = await character.advance(token);
    if (view.status === "ready") revalidatePath("/profile");
    return view;
  } catch (error) {
    console.warn("Character could not move on:", (error as Error)?.message);
    return { status: "unavailable" };
  }
}

export async function removeCharacter(): Promise<{ readonly ok: boolean }> {
  const character = await service();
  if (!character) return { ok: false };
  try {
    await character.remove();
    revalidatePath("/profile");
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

// Saved characters (ADR 0098).
const isSavedId = (value: unknown): value is string => typeof value === "string" && /^chr_[0-9a-f-]{36}$/.test(value);

export async function chooseCharacter(id: unknown): Promise<{ readonly ok: boolean }> {
  if (!isSavedId(id)) return { ok: false };
  const character = await service();
  if (!character) return { ok: false };
  try {
    const ok = await character.choose(id);
    if (ok) revalidatePath("/profile");
    return { ok };
  } catch (error) {
    console.warn("Character could not be chosen:", (error as Error)?.message);
    return { ok: false };
  }
}

export async function deleteSavedCharacter(id: unknown): Promise<{ readonly ok: boolean }> {
  if (!isSavedId(id)) return { ok: false };
  const character = await service();
  if (!character) return { ok: false };
  try {
    const ok = await character.discard(id);
    if (ok) revalidatePath("/profile");
    return { ok };
  } catch (error) {
    console.warn("Saved character could not be deleted:", (error as Error)?.message);
    return { ok: false };
  }
}

export async function buyCharacterSlot(): Promise<Awaited<ReturnType<MemberCharacterService["addSlot"]>> | { readonly status: "unavailable" }> {
  const character = await service();
  if (!character) return { status: "unavailable" };
  try {
    const result = await character.addSlot();
    if (result.status === "added") revalidatePath("/profile");
    return result;
  } catch (error) {
    console.warn("Character place could not be added:", (error as Error)?.message);
    return { status: "unavailable" };
  }
}
