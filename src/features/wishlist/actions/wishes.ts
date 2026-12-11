"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import { createPostgresWishRepository, type Wish } from "@/features/wishlist/repositories/postgres-wish-repository";
import { MAX_WISH_UPLOAD_BYTES, normalizeWishImage, wishCutoutKey, wishImageAddress, wishImageKey, wishPhotoKey } from "@/features/wishlist/server/wish-image";
import { RepositoryValidationError } from "@/lib/errors/repository-error";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { getMessages } from "@/i18n/server";
import { fullMessage } from "@/features/credits/server/room-check";

// The member's own wishes (ADR 0099): add, remove, and "Bought it", which makes the wish a piece in
// the closet (bought today) so its photo can be added there.

export type WishActionResult =
  | { readonly ok: true; readonly wish?: Wish; readonly garmentId?: string; readonly imageUrl?: string | null }
  | { readonly ok: false; readonly message: string };

// The words of a failure, in the member's language.
const words = async () => (await getMessages()).closet.wishActions;

async function memberContext() {
  const session = await getPersonalWorkspaceSession();
  return session.kind === "authenticated" ? session.context : null;
}

// The stored picture goes with its wish; a picture that cannot be removed now is only left behind.
async function dropImage(workspaceId: string, wishId: string) {
  await createSupabaseMediaObjectStore(readSupabaseStorageConfig()).remove([wishImageKey, wishPhotoKey, wishCutoutKey].map((key) => key(workspaceId, wishId))).catch(() => undefined);
}

export async function addWish(input: unknown): Promise<WishActionResult> {
  const t = await words();
  const context = await memberContext();
  if (!context) return { ok: false, message: t.signIn };
  const full = await fullMessage("wishes");
  if (full) return { ok: false, message: full };
  try {
    const wish = await createPostgresWishRepository(runPostgresTransaction, context).add((input ?? {}) as Parameters<ReturnType<typeof createPostgresWishRepository>["add"]>[0]);
    revalidatePath("/closet");
    return { ok: true, wish };
  } catch (error) {
    if (error instanceof RepositoryValidationError) {
      return { ok: false, message: t.invalid };
    }
    console.warn("Wish could not be added:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false, message: t.unavailable };
  }
}

export async function removeWish(input: unknown): Promise<WishActionResult> {
  const t = await words();
  const id = (input as { id?: unknown } | null)?.id;
  if (typeof id !== "string") return { ok: false, message: t.notFound };
  const context = await memberContext();
  if (!context) return { ok: false, message: t.signIn };
  try {
    await createPostgresWishRepository(runPostgresTransaction, context).remove(id);
    await dropImage(context.workspaceId, id);
    revalidatePath("/closet");
    return { ok: true };
  } catch (error) {
    console.warn("Wish could not be removed:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false, message: t.unavailable };
  }
}

// The wish becomes a piece: its name, category, brand and price, bought on `day` (the member's today).
export async function boughtWish(input: unknown): Promise<WishActionResult> {
  const t = await words();
  const { id, day, category } = (input ?? {}) as { id?: unknown; day?: unknown; category?: unknown };
  if (typeof id !== "string" || typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    return { ok: false, message: t.notFound };
  }
  const context = await memberContext();
  if (!context) return { ok: false, message: t.signIn };
  const full = await fullMessage("pieces");
  if (full) return { ok: false, message: full };
  try {
    const wishes = createPostgresWishRepository(runPostgresTransaction, context);
    const wish = await wishes.get(id);
    if (!wish) return { ok: false, message: t.notFound };
    const kind = wish.category ?? (typeof category === "string" ? category : null);
    if (!kind) return { ok: false, message: t.chooseCategory };
    const garment = await createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context).create({
      name: wish.name,
      category: kind as NonNullable<Wish["category"]>,
      brand: wish.brand,
      purchasePrice: wish.price,
      purchasedOn: day,
      notes: wish.note,
    });
    await wishes.remove(id);
    await dropImage(context.workspaceId, id);
    revalidatePath("/closet");
    revalidatePath("/profile");
    return { ok: true, garmentId: garment.id };
  } catch (error) {
    if (error instanceof RepositoryValidationError) return { ok: false, message: t.notAdded };
    console.warn("Bought wish failed:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false, message: t.unavailable };
  }
}

// Gives a wish a picture, or takes it away when none is sent (owner, 2026-11-23). The browser sends
// it already shrunk; the server keeps its own WebP, so whatever arrives is checked here.
export async function setWishImage(form: FormData): Promise<WishActionResult> {
  const t = await words();
  const id = form.get("id");
  const file = form.get("image");
  if (typeof id !== "string") return { ok: false, message: t.notFound };
  const context = await memberContext();
  if (!context) return { ok: false, message: t.signIn };
  const wishes = createPostgresWishRepository(runPostgresTransaction, context);
  const store = createSupabaseMediaObjectStore(readSupabaseStorageConfig());
  const key = wishImageKey(context.workspaceId, id);
  const versions = [wishPhotoKey(context.workspaceId, id), wishCutoutKey(context.workspaceId, id)];
  try {
    if (!(await wishes.get(id))) return { ok: false, message: t.notFound };
    if (!(file instanceof Blob) || file.size === 0) {
      await wishes.setImageUrl(id, null);
      await store.remove([key, ...versions]).catch(() => undefined);
      revalidatePath("/closet");
      return { ok: true, imageUrl: null };
    }
    if (file.size > MAX_WISH_UPLOAD_BYTES) return { ok: false, message: t.tooLarge };
    const picture = await normalizeWishImage(new Uint8Array(await file.arrayBuffer()));
    if (!picture) return { ok: false, message: t.notPicture };
    const imageUrl = wishImageAddress(id, picture);
    // The last picture's own photo and cutout must not be taken for this one's.
    await store.remove(versions);
    await store.write(key, picture, "image/webp");
    await wishes.setImageUrl(id, imageUrl);
    revalidatePath("/closet");
    return { ok: true, imageUrl };
  } catch (error) {
    console.warn("Wish picture failed:", (error as Error)?.name, (error as Error)?.message);
    return { ok: false, message: t.unavailable };
  }
}
