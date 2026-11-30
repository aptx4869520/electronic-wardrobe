import { photoCategory } from "@/features/photo-tools/options";
import { whiteStudioReference } from "@/features/try-on/services/white-studio-reference";
import { KEPT_PHOTO_PREFIXES, OWN_PHOTO_PREFIX } from "@/features/try-on/photo-prefixes";
import { isStudioId, studioPrompt, studioReference, type StudioId } from "@/features/try-on/services/studio-backgrounds";
import { POINT_COST } from "@/features/credits/pricing";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import type { CurrentMemberGarmentRepository } from "@/features/garments/repositories/current-member-garment-repository";
import type { CurrentMemberGarmentMediaRepository } from "@/features/media/repositories/current-member-garment-media-repository";
import type { TryOnRecord, TryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { PHOTO_INPUT_MAX_BYTES, PHOTO_MAX_PRODUCTS, SAVED_PHOTOS_LIMIT, type PhotoTryOnResult, type SavedPhoto } from "@/features/try-on/photo-try-on-types";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import type { ReplicatePredictions } from "@/lib/server/media/replicate-predictions";

const PREFIX = "photo2-white-studio|";
const LEGACY_PREFIX = "photo1|";
// Jobs that start from a kept full-length picture (Photos page): every step is Try-On Max, so the
// face-to-portrait step (the slowest and dearest) is not repeated.
const SAVED_PREFIX = "photo3-saved|";
const PHOTO_PREFIXES = [PREFIX, SAVED_PREFIX, LEGACY_PREFIX] as const;
// Every photo the Photos page keeps, own photos and changed scenes too (photo-prefixes.ts).
const KEPT_PREFIXES = KEPT_PHOTO_PREFIXES;
// The portrait step's words (ADR 0103): what every studio shares, then the white studio's own.
const PORTRAIT_BASE = "Create a realistic full-length fashion photograph of the person identified by face_reference, wearing the referenced product. Match the face identity, skin tone and hair from the reference; do not copy its background or crop. Show the entire person, head and feet, in a natural relaxed front-facing standing pose with arms slightly clear of the torso. The person is fully dressed.";
const STUDIO_PROMPT = PORTRAIT_BASE + " Use a bright white seamless cyclorama studio wall curving continuously into a white floor, soft diffused lighting and subtle natural contact shadows. No hard horizon, visible corners, props, text or frames. Use background_reference for the empty studio setting. Match the product's colour, fabric, details and shape.";
const STARTING = "photo-starting:";
// Each step's prompt kind rides on the look key ("|po": plain, then outer layer). The storage bucket
// accepts images only, so a JSON manifest cannot be stored beside the photos.
const KINDS = { p: "", o: " Wear this outer layer over the existing outfit, open at the front." } as const;
type Kind = keyof typeof KINDS;
const PROMPT = "Put the referenced product on the person. Preserve the person's face, identity, body, pose, background and framing. Keep other clothing unchanged unless this product replaces it. Match the product's colour, fabric and shape.";
const ORDER: Record<string, number> = { bottoms: 0, tops: 1, dresses: 1, outerwear: 2, shoes: 3, bags: 4, accessories: 5 };
export class PhotoInputError extends Error {}
// A short, secret-free account of an error for the server log: names, messages and HTTP statuses only.
export function describeError(error: unknown): string {
  const parts: string[] = [];
  for (let e: unknown = error, depth = 0; e && depth < 4; e = (e as { cause?: unknown }).cause, depth++) {
    const o = e as { name?: unknown; message?: unknown; status?: unknown; statusCode?: unknown };
    parts.push([o.name, o.status ?? o.statusCode, o.message].filter(v => v !== undefined && v !== "").map(String).join(" ").slice(0, 200));
  }
  return parts.join(" <- ") || String(error).slice(0, 200);
}

// `maxSide`: 2048 as always; a 2k result (about 1770 × 2370 from FASHN, ADR 0103) keeps its size at 2560.
export async function normalizeTryOnPhoto(bytes: Uint8Array, maxBytes = PHOTO_INPUT_MAX_BYTES, maxSide = 2048): Promise<Uint8Array> {
  if (!bytes.length || bytes.length > maxBytes) throw new PhotoInputError("Choose a photo under 2 MB after preparation.");
  const b = Buffer.from(bytes);
  const raster = b.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
    || b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    || (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP");
  if (!raster) throw new PhotoInputError("Choose a JPEG, PNG or WebP photo.");
  try {
    const image = sharp(b, { limitInputPixels: 20_000_000, animated: false });
    const meta = await image.metadata();
    if (!meta.width || !meta.height || meta.width < 128 || meta.height < 128) throw new Error("small");
    return new Uint8Array(await image.rotate().resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }).jpeg({ quality: 88 }).toBuffer());
  } catch { throw new PhotoInputError("This photo could not be read. Use a clear photo at least 128 pixels wide and tall."); }
}

interface Product { readonly bytes: Uint8Array; readonly kind: Kind }
interface Manifest { readonly prompts: readonly string[] }
export interface PhotoTryOnDependencies {
  readonly workspaceId: string;
  readonly tryOns: TryOnRepository;
  readonly garments: Pick<CurrentMemberGarmentRepository, "getById">;
  readonly media: Pick<CurrentMemberGarmentMediaRepository, "listGarmentImages">;
  readonly store: MediaObjectStore;
  readonly predictions: ReplicatePredictions;
  readonly dailyLimit: number | null;
  readonly siteDailyLimit: number | null;
  readonly now?: () => Date;
  // The member's points (ADR 0082): when given, each piece put on costs POINT_COST.photoStep.
  readonly points?: { balance(): Promise<{ readonly total: number }> } | null;
  // Whether the member may ask for 2k pictures (ADR 0103): Pro, or an account without limits.
  readonly hd?: boolean;
}

// A 2k job's key ends so (ADR 0103); a 1k job's key is as it always was.
const HD_SUFFIX = "|hd2";
const isHd = (lookKey: string) => lookKey.endsWith(HD_SUFFIX);
// A portrait on another studio than the white one (ADR 0103) names it in its key, before any "|hd2".
const studioOf = (lookKey: string): StudioId | null => {
  const id = /\|bg-([a-z-]+)/.exec(lookKey)?.[1];
  return isStudioId(id) ? id : null;
};
// No studio chosen is the bright default; "soft-white" is the first white studio, word for word.
// A photograph of the member's own as the setting (owner, 2026-11-23: choose the scene when the photo is
// made): its light, colour and mood carried onto the person. Its key ends in "|ref-<hash>".
const REFERENCE_PROMPT = PORTRAIT_BASE + " Place the person in the setting of background_reference, standing on its ground at a natural scale, with the light direction, colour temperature, shadows and mood of that photograph. Keep the setting as it is, with no other people, text or frames. Match the product's colour, fabric, details and shape.";
const hasReference = (lookKey: string) => /\|ref-[0-9a-f]+/.test(lookKey);
const portraitOf = async (studio: StudioId | null) => studio === "soft-white"
  ? { prompt: STUDIO_PROMPT, reference: await whiteStudioReference() }
  : { prompt: studioPrompt(PORTRAIT_BASE, studio ?? "bright"), reference: await studioReference(studio ?? "bright") };

export function createPhotoTryOnService(d: PhotoTryOnDependencies) {
  const now = d.now ?? (() => new Date());
  const since = () => new Date(now().getTime() - 86_400_000);
  const root = (id: string) => `workspaces/${d.workspaceId}/try-on/${id}/photo`;
  const uri = (bytes: Uint8Array) => `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;
  const invalid = (message: string): PhotoTryOnResult => ({ status: "invalid-input", message });
  // A photo FASHN makes here; only these are moved on by advance.
  const isPhoto = (r: TryOnRecord | null): r is TryOnRecord => Boolean(r && PHOTO_PREFIXES.some(p => r.lookKey.startsWith(p)));
  // Any photo the Photos page keeps: listed, deleted, and a starting picture for a new try-on.
  const isKept = (r: TryOnRecord | null): r is TryOnRecord => Boolean(r && KEPT_PREFIXES.some(p => r.lookKey.startsWith(p)));
  const owned = (key: string | null | undefined): key is string => Boolean(key?.startsWith(`workspaces/${d.workspaceId}/`));

  async function view(r: TryOnRecord, steps = 1): Promise<PhotoTryOnResult> {
    if (r.status === "failed") return { status: "failed", id: r.id };
    if (r.status === "ready" && r.storageKey) {
      const urls = await d.store.createSignedReadUrls([r.storageKey], 900);
      const imageUrl = urls.get(r.storageKey);
      return imageUrl ? { status: "ready", id: r.id, imageUrl } : { status: "unavailable" };
    }
    return { status: "processing", id: r.id, step: r.step, steps };
  }
  async function cleanup(id: string) {
    // The member's reference photo goes with the other inputs: kept only while the photo is made.
    await d.store.remove([`${root(id)}/person.jpg`, `${root(id)}/manifest.json`, `${root(id)}/scene-ref.jpg`,
      ...Array.from({ length: PHOTO_MAX_PRODUCTS }, (_, i) => `${root(id)}/product-${i}.jpg`),
      ...Array.from({ length: PHOTO_MAX_PRODUCTS }, (_, i) => `${root(id)}/step-${i}.jpg`)]).catch(() => undefined);
  }
  async function fail(r: TryOnRecord): Promise<PhotoTryOnResult> {
    const moved = await d.tryOns.advance(r.id, r.predictionId, { expectedStep: r.step, step: r.step, predictionId: null, storageKey: null, status: "failed" });
    if (moved) await cleanup(r.id);
    return view((await d.tryOns.getById(r.id)) ?? { ...r, status: "failed" });
  }
  async function manifest(r: TryOnRecord): Promise<Manifest> {
    const prefix = [PREFIX, SAVED_PREFIX].find(p => r.lookKey.startsWith(p));
    const plan = prefix ? r.lookKey.slice(prefix.length).split("|")[1] : undefined;
    if (plan !== undefined) {
      if (!/^[po]{1,8}$/.test(plan) || plan.length > PHOTO_MAX_PRODUCTS) throw new Error("Invalid plan");
      return { prompts: [...plan].map(k => PROMPT + KINDS[k as Kind]) };
    }
    const id = r.id; // Jobs started before the plan moved onto the key kept a manifest file.
    const m = JSON.parse(Buffer.from(await d.store.read(`${root(id)}/manifest.json`)).toString("utf8")) as Manifest;
    if (!Array.isArray(m.prompts) || !m.prompts.length || m.prompts.length > PHOTO_MAX_PRODUCTS || !m.prompts.every(p => typeof p === "string" && p.length < 1500)) throw new Error("Invalid manifest");
    return m;
  }
  async function launch(r: TryOnRecord, m: Manifest): Promise<PhotoTryOnResult> {
    const currentKey = r.storageKey ?? `${root(r.id)}/person.jpg`;
    const marker = `${STARTING}${randomUUID()}`;
    // Reserve the provider start before awaiting network I/O. Concurrent polls cannot start twice.
    if (!(await d.tryOns.advance(r.id, null, { expectedStep: r.step, step: r.step, predictionId: marker, storageKey: currentKey }))) {
      return view((await d.tryOns.getById(r.id)) ?? r, m.prompts.length);
    }
    try {
      const [person, product] = await Promise.all([d.store.read(currentKey), d.store.read(`${root(r.id)}/product-${r.step}.jpg`)]);
      const createPortrait = r.lookKey.startsWith(PREFIX) && r.step === 0;
      const portrait = !createPortrait ? null
        : hasReference(r.lookKey) ? { prompt: REFERENCE_PROMPT, reference: await d.store.read(`${root(r.id)}/scene-ref.jpg`) }
        : await portraitOf(studioOf(r.lookKey));
      const predictionId = await d.predictions.start({ model: createPortrait ? "fashn/product-to-model" : "fashn/tryon-max", input: {
        ...(createPortrait ? {
          face_reference: uri(person), face_reference_mode: "match_reference",
          background_reference: uri(portrait!.reference), aspect_ratio: "3:4",
        } : { model_image: uri(person) }),
        product_image: uri(product), prompt: portrait ? portrait.prompt : m.prompts[r.step],
        generation_mode: "balanced", resolution: isHd(r.lookKey) ? "2k" : "1k", output_format: "jpeg", seed: 42,
      } });
      await d.tryOns.advance(r.id, marker, { step: r.step, predictionId, storageKey: currentKey });
      return view((await d.tryOns.getById(r.id)) ?? r, m.prompts.length);
    } catch (e) {
      console.warn(`Photo try-on ${r.id} step ${r.step} could not start: ${describeError(e)}`);
      return fail({ ...r, predictionId: marker });
    }
  }

  return {
    async allowance(): Promise<PhotoTryOnResult> {
      const remaining = d.dailyLimit === null ? null : Math.max(0, d.dailyLimit - await d.tryOns.countSince(since()));
      if (remaining !== 0 && d.siteDailyLimit !== null && await d.tryOns.countAllSince(since()) >= d.siteDailyLimit) return { status: "site-closed" };
      const balance = d.points ? (await d.points.balance()).total : null;
      return { status: "not-started", remaining, limit: d.dailyLimit, balance, pieceCost: POINT_COST.photoStep, hdPieceCost: d.hd ? POINT_COST.photoStep + POINT_COST.hdStep : null,
        portraitCost: POINT_COST.photoPortrait, hdPortraitCost: d.hd ? POINT_COST.hdPortrait : null };
    },
    // `person` is a face photo; `savedId` instead starts from a kept full-length picture.
    async start(input: { person?: Uint8Array; savedId?: string; product?: Uint8Array; garmentIds?: readonly string[]; hd?: boolean; studio?: StudioId | null; reference?: Uint8Array | null }): Promise<PhotoTryOnResult> {
      let person: Uint8Array; const products: Product[] = []; let worn: string[] = [];
      if (input.hd && !d.hd) return invalid("High resolution is for the Pro pass.");
      // A studio is chosen for a new photo's portrait; a saved photo keeps the background it has.
      const studio = input.savedId || input.reference ? null : input.studio ?? null;
      if (studio && !d.hd) return invalid("Studio backgrounds are for the Pro pass.");
      if (input.reference && (!d.hd || input.savedId)) return invalid("Your own setting photo is for a new photo on the Pro pass.");
      let reference: Uint8Array | null = null;
      if (input.reference) {
        try { reference = await normalizeTryOnPhoto(input.reference); }
        catch (e) { return invalid(e instanceof PhotoInputError ? e.message : "The setting photo could not be prepared."); }
      }
      const prefix = input.savedId ? SAVED_PREFIX : PREFIX;
      try {
        if (input.savedId) {
          if (input.person) return invalid("Choose your face photo or a saved photo, not both.");
          const saved = await d.tryOns.getById(input.savedId);
          if (!isKept(saved) || saved.status !== "ready" || !owned(saved.storageKey)) return invalid("This saved photo is no longer available.");
          person = await normalizeTryOnPhoto(await d.store.read(saved.storageKey), 30 * 1024 * 1024);
        } else if (input.person) person = await normalizeTryOnPhoto(input.person);
        else return invalid("Choose your face photo or a saved photo first.");
        const ids = input.garmentIds ?? [];
        if ((input.product && ids.length) || (!input.product && !ids.length) || ids.length > PHOTO_MAX_PRODUCTS || new Set(ids).size !== ids.length) return invalid("Choose a product photo or up to eight wardrobe pieces.");
        if (input.product) products.push({ bytes: await normalizeTryOnPhoto(input.product), kind: "p" });
        else {
          const garments = await Promise.all(ids.map(id => d.garments.getById(id)));
          if (garments.some(g => !g)) return invalid("A selected piece is unavailable in your wardrobe.");
          const images = await d.media.listGarmentImages(ids);
          const ordered = garments.filter(g => g !== null).sort((a, b) => (ORDER[a.category] ?? 6) - (ORDER[b.category] ?? 6) || a.id.localeCompare(b.id));
          worn = ordered.map(g => g.id);
          for (const g of ordered) {
            const key = images.get(g.id)?.front?.storageKey;
            if (!owned(key)) return invalid("A selected piece has no usable front photo.");
            products.push({ bytes: await normalizeTryOnPhoto(await d.store.read(key), 20 * 1024 * 1024),
              kind: g.category === "outerwear" ? "o" : "p" });
          }
        }
      } catch (e) { return invalid(e instanceof PhotoInputError ? e.message : "The photos could not be prepared."); }
      const hash = createHash("sha256").update(prefix);
      if (prefix === PREFIX) {
        const portrait = reference ? { prompt: REFERENCE_PROMPT, reference } : await portraitOf(studio);
        hash.update(portrait.prompt).update(portrait.reference);
      }
      hash.update(person);
      for (const p of products) hash.update(createHash("sha256").update(p.bytes).update(PROMPT + KINDS[p.kind]).digest());
      // A new photo's first step makes the portrait from the face (5 points, 8 at 2k); every other step puts
      // one piece on (2 points, 4 at 2k).
      const stepCost = POINT_COST.photoStep + (input.hd ? POINT_COST.hdStep : 0);
      const portraitCost = input.hd ? POINT_COST.hdPortrait : POINT_COST.photoPortrait;
      const cost = prefix === PREFIX ? portraitCost + stepCost * (products.length - 1) : stepCost * products.length;
      const claim = await d.tryOns.claim(`${prefix}${hash.digest("hex")}|${products.map(p => p.kind).join("")}${studio ? `|bg-${studio}` : ""}${reference ? `|ref-${createHash("sha256").update(reference).digest("hex").slice(0, 16)}` : ""}${input.hd ? HD_SUFFIX : ""}`, {
        member: d.dailyLimit ?? Infinity, site: d.siteDailyLimit ?? Infinity,
        ...(d.points ? { cost, at: now() } : {}),
      }, since(), worn);
      if (claim.kind === "quota-exceeded" || claim.kind === "site-closed") return { status: claim.kind };
      if (claim.kind === "points-short") return { status: "points-short", cost, balance: claim.balance };
      const r = claim.record;
      if (claim.kind === "existing") return view(r, products.length);
      try {
        for (let i = 0; i < products.length; i++) await d.store.write(`${root(r.id)}/product-${i}.jpg`, products[i].bytes, "image/jpeg");
        if (reference) await d.store.write(`${root(r.id)}/scene-ref.jpg`, reference, "image/jpeg");
        // Written last: a poll waits for it, so it never starts from a half-uploaded job.
        await d.store.write(`${root(r.id)}/person.jpg`, person, "image/jpeg");
        return launch(r, await manifest(r));
      } catch (e) {
        console.warn(`Photo try-on ${r.id} inputs could not be saved: ${describeError(e)}`);
        return fail(r);
      }
    },
    async list(): Promise<readonly SavedPhoto[]> {
      const records = (await d.tryOns.listReadyByPrefix(KEPT_PREFIXES, SAVED_PHOTOS_LIMIT)).filter(r => owned(r.storageKey));
      const urls = await d.store.createSignedReadUrls(records.map(r => r.storageKey as string), 3600);
      return records.flatMap(r => { const imageUrl = urls.get(r.storageKey as string);
        return imageUrl ? [{ id: r.id, imageUrl, createdAt: r.updatedAt.toISOString(), category: photoCategory(r.lookKey), garmentIds: r.garmentIds ?? null }] : []; });
    },
    // Sets the picture aside (it still counts toward the day's limit) and deletes its file.
    async remove(id: string): Promise<boolean> {
      const r = await d.tryOns.getById(id);
      if (!isKept(r) || r.status !== "ready") return false;
      const key = await d.tryOns.retire(r.lookKey);
      if (owned(key)) await d.store.remove([key]);
      return true;
    },
    // The member's own outfit photo (ADR 0103), kept as it is: nothing is made and nothing is charged.
    // Pro only, like the scene change it is mostly for.
    async keepOwn(bytes: Uint8Array): Promise<PhotoTryOnResult> {
      if (!d.hd) return invalid("Your own photos are for the Pro pass.");
      let photo: Uint8Array;
      try { photo = await normalizeTryOnPhoto(bytes); }
      catch (e) { return invalid(e instanceof PhotoInputError ? e.message : "The photo could not be prepared."); }
      const claim = await d.tryOns.claim(`${OWN_PHOTO_PREFIX}${createHash("sha256").update(photo).digest("hex")}`,
        { member: Infinity, site: Infinity }, since(), null);
      if (claim.kind !== "claimed" && claim.kind !== "existing") return { status: "unavailable" };
      if (claim.kind === "existing") return view(claim.record);
      const key = `${root(claim.record.id)}/result.jpg`;
      await d.store.write(key, photo, "image/jpeg");
      await d.tryOns.advance(claim.record.id, null, { step: 1, predictionId: null, storageKey: key, status: "ready" });
      return view({ ...claim.record, status: "ready", storageKey: key });
    },
    async advance(id: string): Promise<PhotoTryOnResult> {
      const r = await d.tryOns.getById(id);
      if (!isPhoto(r)) return { status: "unavailable" };
      if (r.status !== "processing") return view(r);
      if (now().getTime() - r.updatedAt.getTime() > 20 * 60_000) { console.warn(`Photo try-on ${id} step ${r.step} timed out`); return fail(r); }
      let m: Manifest;
      try { m = await manifest(r); } catch { return view(r); }
      if (!r.predictionId) {
        // An initial upload may still be committing; the person photo is written last.
        if (!r.storageKey && !(await d.store.stat(`${root(id)}/person.jpg`))) return view(r, m.prompts.length);
        return launch(r, m);
      }
      if (r.predictionId.startsWith(STARTING)) return view(r, m.prompts.length);
      try {
        const state = await d.predictions.check(r.predictionId);
        if (state.status === "running") return view(r, m.prompts.length);
        if (state.status === "failed") { console.warn(`Photo try-on ${id} step ${r.step}: the provider failed`); return fail(r); }
        const bytes = await normalizeTryOnPhoto(await d.predictions.download(state.output), 30 * 1024 * 1024, isHd(r.lookKey) ? 2560 : 2048);
        const last = r.step + 1 === m.prompts.length;
        const key = `${root(id)}/${last ? "result" : `step-${r.step}`}.jpg`;
        await d.store.write(key, bytes, "image/jpeg");
        const moved = await d.tryOns.advance(id, r.predictionId, { expectedStep: r.step, step: r.step + 1, predictionId: null, storageKey: key, ...(last ? { status: "ready" as const } : {}) });
        if (moved && last) await cleanup(id);
        return view((await d.tryOns.getById(id)) ?? r, m.prompts.length);
      } catch (e) { // Retry transient provider/storage failures without a second start.
        console.warn(`Photo try-on ${id} step ${r.step} will retry: ${describeError(e)}`);
        return view(r, m.prompts.length);
      }
    },
  };
}
export type PhotoTryOnService = ReturnType<typeof createPhotoTryOnService>;
