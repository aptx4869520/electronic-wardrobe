"use server";

import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { GARMENT_CATEGORIES, GARMENT_SEASONS, isSubcategoryOf, keepsSize, MAX_GARMENT_STYLES, MAX_PURCHASE_PRICE, MAX_SIZE_LENGTH, normalizeSize, normalizeStyle } from "@/features/garments/constants";
import { keptCollection, MAX_STYLE_NUMBER_LENGTH, parseCollection } from "@/features/garments/collection";
import { parseMeasurements, sizeKindOf } from "@/features/garments/measurements";
import { createPostgresCurrentMemberGarmentRepository } from "@/features/garments/repositories/postgres-current-member-garment-repository";
import type { GarmentCategory, GarmentSeason, GarmentStyle } from "@/features/garments/types";
import { garmentImageServiceFor, warmUpGarmentPhotoModels } from "@/features/media/server/garment-image-service";
import { GarmentImageUploadError } from "@/features/media/services/garment-image-upload";
import { limitsFor } from "@/features/try-on/services/try-on-service";
import {
  RepositoryConflictError,
  RepositoryEntityNotFoundError,
  RepositoryValidationError,
} from "@/lib/errors/repository-error";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { purchaseDate } from "@/features/garments/purchase-date";
import { getMessages } from "@/i18n/server";
import { fullMessage } from "@/features/credits/server/room-check";

export type ActionResult<Data = Record<never, never>> =
  | ({ readonly ok: true } & Data)
  | { readonly ok: false; readonly message: string; readonly signInRequired?: boolean };

const MAX_TEXT = 120;

async function memberContext() {
  const session = await getPersonalWorkspaceSession();
  if (session.kind === "authenticated") return session.context;
  return null;
}

function signInRequired<Data>(t: { readonly signIn: string }): ActionResult<Data> {
  return { ok: false, message: t.signIn, signInRequired: true };
}

function optionalText(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.length > MAX_TEXT) return undefined;
  return value.trim() || null;
}

// A price in whole New Taiwan dollars, or null for none; undefined when it is not one (ADR 0048).
function optionalPrice(value: unknown): number | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  const price = typeof value === "number" ? value : Number(value);
  return Number.isInteger(price) && price >= 0 && price <= MAX_PURCHASE_PRICE ? price : undefined;
}

// One style (a known key or the member's own word), normalized; undefined when it is not valid.
function styleList(value: unknown): GarmentStyle[] | undefined {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_GARMENT_STYLES) return undefined;
  const styles = value.map((style) => (typeof style === "string" ? normalizeStyle(style) : null));
  if (styles.some((style) => style === null)) return undefined;
  return [...new Set(styles as string[])];
}

export async function createGarment(input: unknown): Promise<ActionResult<{ readonly garmentId: string }>> {
  const t = (await getMessages()).closet.actions;
  const draft = (input ?? {}) as Record<string, unknown>;
  const name = typeof draft.name === "string" ? draft.name.trim() : "";
  const brand = optionalText(draft.brand);
  const color = optionalText(draft.color);
  const material = optionalText(draft.material);
  // The size on its tag (ADR 0091), tidied; none for a bag.
  const writtenSize = optionalText(draft.size);
  const size = typeof writtenSize === "string" && GARMENT_CATEGORIES.includes(draft.category as GarmentCategory) && keepsSize(draft.category as string)
    ? normalizeSize(writtenSize, draft.category as string) ?? undefined
    : writtenSize === null ? null : undefined;
  const season = draft.season === undefined || draft.season === "" ? null : draft.season;
  const subcategory = typeof draft.subcategory === "string" && draft.subcategory !== "" ? draft.subcategory : null;
  const purchasePrice = optionalPrice(draft.purchasePrice);
  const purchasedOn = purchaseDate(draft.purchasedOn);
  // The collection and style number (ADR 0113): either may be left empty.
  const writtenCollection = optionalText(draft.collection);
  const collection = writtenCollection ? parseCollection(writtenCollection) : null;
  if (writtenCollection === undefined || (writtenCollection && !collection)) return { ok: false, message: t.collectionForm };
  const styleNumber = optionalText(draft.styleNumber);
  if (styleNumber === undefined || (styleNumber?.length ?? 0) > MAX_STYLE_NUMBER_LENGTH) return { ok: false, message: t.keepTo(MAX_STYLE_NUMBER_LENGTH) };
  const styles = styleList(draft.styles);
  // Flat sizes (ADR 0052): the kinds the try-on lays on by code, and dresses.
  const sizeKind = GARMENT_CATEGORIES.includes(draft.category as GarmentCategory)
    ? sizeKindOf(draft.category as GarmentCategory, subcategory)
    : null;
  const sizes = draft.measurements === undefined || draft.measurements === null
    ? { measurements: null }
    : sizeKind ? parseMeasurements(sizeKind, draft.measurements, (await getMessages()).closet.sizes) : { error: t.sizesKept };
  if ("error" in sizes) return { ok: false, message: sizes.error };
  if (
    !name
    || name.length > MAX_TEXT
    || !GARMENT_CATEGORIES.includes(draft.category as GarmentCategory)
    || !isSubcategoryOf(draft.category as string, subcategory)
    || purchasePrice === undefined
    || purchasedOn === undefined
    || styles === undefined
    || brand === undefined
    || color === undefined
    || material === undefined
    || size === undefined
    || (season !== null && !GARMENT_SEASONS.includes(season as GarmentSeason))
  ) {
    return { ok: false, message: t.checkNameCategory };
  }

  const context = await memberContext();
  if (!context) return signInRequired(t);
  const full = await fullMessage("pieces");
  if (full) return { ok: false, message: full };
  try {
    const garment = await createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context).create({
      name,
      category: draft.category as GarmentCategory,
      subcategory,
      purchasePrice,
      purchasedOn,
      styles,
      brand,
      color,
      material,
      size,
      season: season as GarmentSeason | null,
      collection: collection && keptCollection(collection),
      styleNumber,
      measurements: sizes.measurements,
    });
    return { ok: true, garmentId: garment.id };
  } catch (error) {
    if (error instanceof RepositoryValidationError) {
      return { ok: false, message: t.checkNameCategory };
    }
    return { ok: false, message: t.unavailable };
  }
}

export async function beginGarmentImageUpload(
  input: unknown,
): Promise<ActionResult<{ readonly assetId: string; readonly uploadUrl: string }>> {
  const t = (await getMessages()).closet.actions;
  const request = (input ?? {}) as Record<string, unknown>;
  const context = await memberContext();
  if (!context) return signInRequired(t);
  try {
    const begun = await garmentImageServiceFor(context).begin({
      garmentId: String(request.garmentId ?? ""),
      role: String(request.role ?? ""),
      mimeType: String(request.mimeType ?? ""),
      byteSize: Number(request.byteSize),
    });
    return { ok: true, ...begun };
  } catch (error) {
    if (error instanceof GarmentImageUploadError) return { ok: false, message: error.message };
    return { ok: false, message: t.unavailable };
  }
}

export async function finalizeGarmentImageUpload(
  input: unknown,
): Promise<ActionResult<{ readonly backgroundRemoved: boolean }>> {
  const t = (await getMessages()).closet.actions;
  const request = (input ?? {}) as Record<string, unknown>;
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return signInRequired(t);
  const context = session.context;
  try {
    const result = await garmentImageServiceFor(context, { charge: limitsFor(session.viewer).charge }).finalize({ assetId: String(request.assetId ?? ""), note: typeof request.note === "string" ? request.note : null });
    revalidatePath("/closet");
    revalidatePath("/outfits");
    return { ok: true, backgroundRemoved: result.backgroundRemoved };
  } catch (error) {
    if (error instanceof GarmentImageUploadError) return { ok: false, message: error.message };
    return { ok: false, message: t.unavailable };
  }
}

// The saved looks a piece is in, so deleting it can say what else changes.
export async function lookNamesForGarment(input: unknown): Promise<ActionResult<{ readonly looks: readonly string[] }>> {
  const t = (await getMessages()).closet.actions;
  const garmentId = String((input as { garmentId?: unknown } | null)?.garmentId ?? "");
  if (!/^garment_[0-9a-f-]{36}$/.test(garmentId)) return { ok: false, message: t.notFound };
  const context = await memberContext();
  if (!context) return signInRequired(t);
  try {
    const looks = await createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context).lookNamesUsing(garmentId);
    return { ok: true, looks };
  } catch {
    return { ok: false, message: t.unavailable };
  }
}

// With `fromLooks`, the piece also leaves the saved looks that use it (a look left empty is deleted).
export async function deleteGarment(input: unknown): Promise<ActionResult> {
  const t = (await getMessages()).closet.actions;
  const { garmentId: rawId, fromLooks } = (input ?? {}) as { garmentId?: unknown; fromLooks?: unknown };
  const garmentId = String(rawId ?? "");
  if (!/^garment_[0-9a-f-]{36}$/.test(garmentId)) return { ok: false, message: t.notFound };
  const context = await memberContext();
  if (!context) return signInRequired(t);
  try {
    await createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context)
      .remove(garmentId, { fromLooks: fromLooks === true });
  } catch (error) {
    if (error instanceof RepositoryConflictError) {
      return { ok: false, message: t.inSavedLook };
    }
    if (error instanceof RepositoryEntityNotFoundError) return { ok: false, message: t.notFound };
    return { ok: false, message: t.unavailable };
  }
  // The images are queued for cleanup in the same transaction; removing the objects now is a
  // convenience, and anything left is removed on a later pass.
  await garmentImageServiceFor(context).cleanUp().catch(() => undefined);
  revalidatePath("/closet");
  revalidatePath("/outfits");
  revalidatePath("/model");
  return { ok: true };
}

// Keeps a piece out of what friends see, or shows it again (ADR 0030).
export async function setGarmentHiddenFromFriends(input: unknown): Promise<ActionResult> {
  const t = (await getMessages()).closet.actions;
  const { garmentId, hidden } = (input ?? {}) as { garmentId?: unknown; hidden?: unknown };
  if (typeof garmentId !== "string" || !/^garment_[0-9a-f-]{36}$/.test(garmentId) || typeof hidden !== "boolean") {
    return { ok: false, message: t.notFound };
  }
  const context = await memberContext();
  if (!context) return signInRequired(t);
  try {
    const changed = await createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context)
      .setHiddenFromFriends(garmentId, hidden);
    if (!changed) return { ok: false, message: t.notFound };
  } catch {
    return { ok: false, message: t.unavailable };
  }
  revalidatePath("/closet");
  return { ok: true };
}

// Sets what kind of bag or accessory a piece is (ADR 0047); empty clears it. The database refuses a
// kind that does not belong to the piece's category.
export async function setGarmentSubcategory(input: unknown): Promise<ActionResult> {
  const t = (await getMessages()).closet.actions;
  const { garmentId, subcategory } = (input ?? {}) as { garmentId?: unknown; subcategory?: unknown };
  if (typeof garmentId !== "string" || !/^garment_[0-9a-f-]{36}$/.test(garmentId) || typeof subcategory !== "string") {
    return { ok: false, message: t.notFound };
  }
  const context = await memberContext();
  if (!context) return signInRequired(t);
  try {
    await createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context)
      .updateMetadata(garmentId, { subcategory: subcategory || null });
  } catch (error) {
    if (error instanceof RepositoryValidationError) return { ok: false, message: t.kindMismatch };
    return { ok: false, message: t.unavailable };
  }
  revalidatePath("/closet");
  return { ok: true };
}

// Saves a piece's flat sizes (ADR 0052), checked against its kind; all left empty clears them. Only
// tops, outerwear and trousers keep sizes: they are what the try-on lays on by code.
export async function setGarmentMeasurements(input: unknown): Promise<ActionResult> {
  const t = (await getMessages()).closet.actions;
  const { garmentId, measurements } = (input ?? {}) as { garmentId?: unknown; measurements?: unknown };
  if (typeof garmentId !== "string" || !/^garment_[0-9a-f-]{36}$/.test(garmentId)) {
    return { ok: false, message: t.notFound };
  }
  const context = await memberContext();
  if (!context) return signInRequired(t);
  const repository = createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context);
  try {
    const garment = await repository.getById(garmentId);
    if (!garment) return { ok: false, message: t.notFound };
    const kind = sizeKindOf(garment.category, garment.subcategory);
    if (!kind) return { ok: false, message: t.sizesKept };
    const parsed = parseMeasurements(kind, measurements, (await getMessages()).closet.sizes);
    if ("error" in parsed) return { ok: false, message: parsed.error };
    await repository.updateMetadata(garmentId, { measurements: parsed.measurements });
  } catch (error) {
    if (error instanceof RepositoryEntityNotFoundError) return { ok: false, message: t.notFound };
    if (error instanceof RepositoryValidationError) return { ok: false, message: t.sizesNotSaved };
    return { ok: false, message: t.unavailable };
  }
  revalidatePath("/closet");
  return { ok: true };
}

// Changes a piece's price and styles from its record (ADR 0048). Either may be left out.
export async function setGarmentPriceAndStyles(input: unknown): Promise<ActionResult> {
  const t = (await getMessages()).closet.actions;
  const draft = (input ?? {}) as { garmentId?: unknown; purchasePrice?: unknown; styles?: unknown };
  if (typeof draft.garmentId !== "string" || !/^garment_[0-9a-f-]{36}$/.test(draft.garmentId)) {
    return { ok: false, message: t.notFound };
  }
  const purchasePrice = "purchasePrice" in draft ? optionalPrice(draft.purchasePrice) : null;
  const styles = "styles" in draft ? styleList(draft.styles) : [];
  if (purchasePrice === undefined) return { ok: false, message: t.priceWhole };
  if (styles === undefined) return { ok: false, message: t.styleOne };
  const context = await memberContext();
  if (!context) return signInRequired(t);
  try {
    await createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context).updateMetadata(draft.garmentId, {
      ...("purchasePrice" in draft ? { purchasePrice } : {}),
      ...("styles" in draft ? { styles } : {}),
    });
  } catch (error) {
    if (error instanceof RepositoryValidationError) return { ok: false, message: t.notSavedValues };
    return { ok: false, message: t.unavailable };
  }
  revalidatePath("/closet");
  revalidatePath("/profile");
  return { ok: true };
}

// When a piece was bought (ADR 0099), changed from its record; "" clears it.
export async function setGarmentPurchaseDate(input: unknown): Promise<ActionResult> {
  const t = (await getMessages()).closet.actions;
  const draft = (input ?? {}) as { garmentId?: unknown; purchasedOn?: unknown };
  if (typeof draft.garmentId !== "string" || !/^garment_[0-9a-f-]{36}$/.test(draft.garmentId)) {
    return { ok: false, message: t.notFound };
  }
  const purchasedOn = purchaseDate(draft.purchasedOn);
  if (purchasedOn === undefined) return { ok: false, message: t.chooseDay };
  const context = await memberContext();
  if (!context) return signInRequired(t);
  try {
    await createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context).updateMetadata(draft.garmentId, { purchasedOn });
  } catch (error) {
    if (error instanceof RepositoryValidationError) return { ok: false, message: t.notSavedDay };
    return { ok: false, message: t.unavailable };
  }
  revalidatePath("/closet");
  revalidatePath("/profile");
  return { ok: true };
}

// The fields of a piece's record that are written in its own words (owner, 2026-10-27: each changed in
// place). Notes may run longer than the rest.
const DETAIL_FIELDS = { name: 120, brand: 120, color: 120, material: 120, notes: 500, styleNumber: MAX_STYLE_NUMBER_LENGTH } as const;
export type GarmentDetailField = keyof typeof DETAIL_FIELDS | "season" | "category" | "size" | "collection";

// Changes one field of a piece's record. The name cannot be emptied; the others clear with "".
// A new category clears the kind (ADR 0047), since kinds belong to one category each, and the sizes
// (ADR 0052), which a top and a pair of trousers do not share.
export async function setGarmentDetail(input: unknown): Promise<ActionResult> {
  const t = (await getMessages()).closet.actions;
  const { garmentId, field, value } = (input ?? {}) as { garmentId?: unknown; field?: unknown; value?: unknown };
  if (typeof garmentId !== "string" || !/^garment_[0-9a-f-]{36}$/.test(garmentId)) {
    return { ok: false, message: t.notFound };
  }
  if (typeof value !== "string") return { ok: false, message: t.notSaved };
  const text = value.trim();
  let change: Record<string, string | null> & { measurements?: null };
  // A size is tidied for the piece's category, so the category is read first.
  let sizeFor: string | null = null;
  if (field === "size") {
    if (text.length > MAX_SIZE_LENGTH) return { ok: false, message: t.keepTo(MAX_SIZE_LENGTH) };
    change = {};
    sizeFor = text;
  } else if (field === "season") {
    if (text !== "" && !GARMENT_SEASONS.includes(text as GarmentSeason)) return { ok: false, message: t.chooseSeason };
    change = { season: text || null };
  } else if (field === "collection") {
    const collection = text ? parseCollection(text) : null;
    if (text && !collection) return { ok: false, message: t.collectionForm };
    change = { collection: collection && keptCollection(collection) };
  } else if (field === "category") {
    if (!GARMENT_CATEGORIES.includes(text as GarmentCategory)) return { ok: false, message: t.chooseCategory };
    change = { category: text, subcategory: null, measurements: null };
  } else if (typeof field === "string" && field in DETAIL_FIELDS) {
    const limit = DETAIL_FIELDS[field as keyof typeof DETAIL_FIELDS];
    if (text.length > limit) return { ok: false, message: t.keepTo(limit) };
    if (field === "name" && !text) return { ok: false, message: t.needsName };
    change = { [field]: text || null };
  } else {
    return { ok: false, message: t.notSaved };
  }
  const context = await memberContext();
  if (!context) return signInRequired(t);
  try {
    const repository = createPostgresCurrentMemberGarmentRepository(runPostgresTransaction, context);
    if (field === "size" || field === "category") {
      const garment = await repository.getById(garmentId);
      if (!garment) return { ok: false, message: t.notFound };
      if (field === "size") {
        if (!keepsSize(garment.category)) return { ok: false, message: t.bagsNoSize };
        change = { size: sizeFor ? normalizeSize(sizeFor, garment.category) : null };
      } else if ((garment.category === "footwear") !== (text === "footwear") || !keepsSize(text)) {
        // A shoe's EU size and a garment's M do not carry over to each other, nor to a bag.
        change = { ...change, size: null };
      }
    }
    await repository.updateMetadata(garmentId, change);
  } catch (error) {
    if (error instanceof RepositoryValidationError) return { ok: false, message: t.notSavedValue };
    return { ok: false, message: t.unavailable };
  }
  revalidatePath("/closet");
  return { ok: true };
}

// Called when the add-a-piece screen opens, so the hanger model is awake by the time photos
// are submitted. Members only; repeated calls within a few minutes are ignored.
export async function prepareGarmentPhotoProcessing(): Promise<void> {
  if (await memberContext()) await warmUpGarmentPhotoModels();
}
