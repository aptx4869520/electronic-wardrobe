import type { GarmentCategory } from "@/features/garments/types";
import { isAdmin } from "@/features/admin/admin-access";
import { SAVED_PHOTOS_LIMIT, type SavedPhoto } from "@/features/try-on/photo-try-on-types";
import type {
  CurrentMemberGarment,
  CurrentMemberGarmentRepository,
} from "@/features/garments/repositories/current-member-garment-repository";
import type { CurrentMemberGarmentMediaRepository } from "@/features/media/repositories/current-member-garment-media-repository";
import { decodePicture, encodeCutout, layLook, type LaidLook } from "@/features/try-on/layering/look";
import { mannequinMasks } from "@/features/try-on/layering/mannequin";
import { compose, type Picture } from "@/features/try-on/layering/shade";
import type { TryOnRecord, TryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import {
  finishedPicture,
  garmentInput,
  referenceJpeg,
  stepPicture,
  toDataUri,
} from "@/features/try-on/server/try-on-images";
import {
  BACK_KEY_PREFIX,
  isBackKey,
  lookKeyBody,
  planCost,
  planTryOn,
  TRY_ON_CATEGORIES,
  type TryOnPlan,
  type TryOnSide,
  type TryOnStep,
} from "@/features/try-on/try-on-plan";
import { openingKeyOf, roughOpeningKeyOf } from "@/lib/server/media/front-opening";
import { bodyId, bodyIdOfKey } from "@/features/try-on/body/body-key";
import type { BodySpec } from "@/features/try-on/body/body-model";
import { defaultMannequinOnly, type BodyMannequin, type MannequinSource } from "@/features/try-on/server/mannequin-pictures";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import type { ReplicatePredictions } from "@/lib/server/media/replicate-predictions";

// Member try-on pictures (ADR 0026). A look is dressed only when the member asks: each request
// either starts the next AI step or reports progress, so no request waits for a model for long;
// the browser keeps asking until the picture is ready. Finished pictures are kept and reused.

const DEFAULT_DAILY_LIMIT = 3;
const DEFAULT_SITE_DAILY_LIMIT = 40;

// "off" for no limit, a whole number for that limit; anything else keeps `fallback`, so a typo never
// removes a limit.
function readLimit(value: string | undefined, fallback: number): number | null {
  const text = value?.trim().toLowerCase();
  if (text === "off") return null;
  if (text && /^\d+$/.test(text) && Number(text) > 0) return Number(text);
  return fallback;
}

// New pictures per member per rolling day (3 from 2026-10-25, owner: classmates' testing must stay
// cheap): 3 unless TRY_ON_DAILY_LIMIT says otherwise, "off" for no limit or a whole number. Anything
// else keeps 3, so a typo never removes the limit.
export function tryOnDailyLimit(environment: Readonly<Record<string, string | undefined>> = process.env): number | null {
  return readLimit(environment.TRY_ON_DAILY_LIMIT, DEFAULT_DAILY_LIMIT);
}

// New pictures per rolling day for the whole site together (2026-10-25, owner): 40 unless
// TRY_ON_SITE_DAILY_LIMIT says otherwise. Accounts are free to make, so a per-member limit alone
// does not cap what try-on costs in a day; this does.
export function tryOnSiteDailyLimit(environment: Readonly<Record<string, string | undefined>> = process.env): number | null {
  return readLimit(environment.TRY_ON_SITE_DAILY_LIMIT, DEFAULT_SITE_DAILY_LIMIT);
}

// Members with no daily limit (2026-10-25, owner): TRY_ON_UNLIMITED_EMAILS, comma-separated, kept in
// the environment rather than the code. Only an address Firebase has verified counts, so signing up
// with someone else's address does not get their allowance.
// A listed member is held by neither limit (the site's own demos must not stop when classmates have
// used the day), though their pictures still count toward the site's total.
export function limitsFor(
  viewer: { readonly email?: string | null; readonly emailVerified?: boolean },
  environment: Readonly<Record<string, string | undefined>> = process.env,
): { readonly daily: number | null; readonly site: number | null; readonly charge: boolean } {
  const email = viewer.email?.trim().toLowerCase();
  const unlimited = (environment.TRY_ON_UNLIMITED_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  if (email && viewer.emailVerified === true && unlimited.includes(email)) return { daily: null, site: null, charge: false };
  // Administrators (ADR 0097) are held by neither daily limit, but still pay in points unless they are
  // also on the no-charge list above.
  if (isAdmin(viewer, environment)) return { daily: null, site: null, charge: true };
  // Since 2026-11-17 (ADR 0082) members pay in points instead of a daily number of try-ons; the site's
  // daily limit stays as a safety net.
  return { daily: null, site: tryOnSiteDailyLimit(environment), charge: true };
}

export const TRY_ON_POLICY = {
  // Reused pictures and failed attempts do not count; null is no limit.
  dailyLimit: tryOnDailyLimit(),
  siteDailyLimit: tryOnSiteDailyLimit(),
  readUrlSeconds: 60 * 60,
  // A look that has not moved on for this long is given up (a model or the network kept failing).
  stalledAfterMs: 10 * 60 * 1000,
} as const;

// Every step runs on FASHN (ADR 0057, 0079, 0081): garments by Try-On Max, the back view by Edit, the
// backdrop by Background Remove; balanced mode at 1k, 2 credits (about US$0.15) a picture, 1 for the
// cutout. The image models, IDM-VTON and flux-canny-dev are gone: not for commercial use, or they wore
// a jacket like a cape. Measured 2026-11-17 on the account's balance: boots, a tote and a turned back,
// 2 credits each, all as asked.
export const FASHN_TRY_ON_MODEL = "fashn/tryon-max";
export const FASHN_EDIT_MODEL = "fashn/edit";
export const FASHN_CUTOUT_MODEL = "fashn/background-remove";
export const FASHN_TRY_ON_PROMPT = "try on the garment to the mannequin";
const FASHN_SETTINGS = { generation_mode: "balanced", resolution: "1k", output_format: "jpeg", seed: 42 } as const;

// Bags and accessories, last, each worn as its kind is (ADR 0047). The places were tested with the image
// models (2026-10-23): a bag held "in the hand" without a side bent the arm across the clothes, and a
// backpack went on the chest until told it sits behind the body. Try-On Max took a tote by the hand on
// the first try (2026-11-17).
const SIDE = "the mannequin's left (the right side of the picture)";
const WORN_AS: Readonly<Record<string, string>> = {
  tote: `it hangs by its handles from ${SIDE} hand, beside the leg and slightly away from the body, so the clothes stay fully visible`,
  handbag: `it hangs by its top handle from ${SIDE} hand, beside the leg and slightly away from the body`,
  shoulder: `its short strap rests over ${SIDE} shoulder and the bag sits under that arm against the side of the body at waist height`,
  crossbody: "its long strap runs diagonally across the chest from the mannequin's right shoulder to its left hip, and the bag rests on the left hip (the right side of the picture), over the clothes",
  clutch: `it is held flat in ${SIDE} hand, the hand down at its side, the clutch against the thigh`,
  backpack: "it is worn the normal way, on the mannequin's back, behind the body: the bag itself is hidden behind the mannequin and does not appear on the chest or stomach; only its two shoulder straps are visible, coming over the tops of both shoulders and running down the front of the chest over the clothes",
  "belt-bag": "it is worn around the waist over the clothes, the bag at the front centre of the waist",
  hat: "it sits on the mannequin's head as a person would wear it, level and centred",
  scarf: "it is wrapped once around the neck over the clothes, both ends hanging down the front",
  belt: "it is fastened around the waist over the clothes, the buckle at the front centre",
  sunglasses: "they are worn on the face at eye level, resting where a person's nose and ears would be",
  necklace: "it is worn around the neck, resting on the collarbone over the clothes",
  gloves: "they are worn on both hands, each finger inside the glove",
};

// What Try-On Max is told for each kind of step.
export function tryOnPrompt(step: { readonly kind: "dress" } | { readonly kind: "layer"; readonly wear: string; readonly item?: string }): string {
  if (step.kind === "dress") return FASHN_TRY_ON_PROMPT;
  if (step.wear === "footwear") return "try on the shoes to the mannequin's bare feet, one shoe on each foot";
  if (step.wear === "bag" || step.wear === "accessory") {
    return `put the item on the mannequin: ${WORN_AS[step.item ?? "tote"] ?? WORN_AS.tote}; keep its pose and clothes`;
  }
  return "try on the dress to the mannequin, its full length and shape as in the photo";
}

// The back view (ADR 0041) turns the finished front around in one step, with Edit (ADR 0081): one
// image, the front; tested 2026-11-17 on a jacket over a shirt, the back of both as expected.
export const turnPrompt = () =>
  "Show the same faceless white display mannequin in the same outfit from directly behind: the back of every "
  + "garment, each exactly as long as in the front view, the feet as they are, standing flat. Same pose, size "
  + "and position in the frame, same light grey background, lighting and camera. No labels, logos or text.";

export type TryOnView =
  | { readonly status: "processing"; readonly id: string; readonly step: number; readonly steps: number }
  | { readonly status: "ready"; readonly id: string; readonly imageUrl: string }
  | { readonly status: "failed"; readonly id: string }
  // Never asked for (or only failed so far): `remaining` of `limit` new try-ons are left today
  // (both null when there is no limit).
  // `cost` and `balance`: the points it takes and the member has (ADR 0082), null when not charged.
  | {
      readonly status: "not-started";
      readonly remaining: number | null;
      readonly limit: number | null;
      readonly cost: number | null;
      readonly balance: number | null;
    }
  | { readonly status: "quota-exceeded" }
  // The member's points do not cover the look.
  | { readonly status: "points-short"; readonly cost: number; readonly balance: number }
  // Everyone's new try-ons for the day are used (the site's limit); kept pictures still open.
  | { readonly status: "site-closed" }
  // The back view is dressed to match the finished front (ADR 0041), so the front comes first.
  | { readonly status: "front-first" }
  | { readonly status: "nothing-to-wear" };

export interface TryOnServiceDependencies {
  readonly workspaceId: string;
  readonly tryOns: TryOnRepository;
  readonly garments: Pick<CurrentMemberGarmentRepository, "getById">;
  readonly media: Pick<CurrentMemberGarmentMediaRepository, "listGarmentImages">;
  // The member's wishes (owner, 2026-11-23): a wish with a picture and a kind is worn like a piece,
  // from its picture's key, to see it with the wardrobe before buying. Left out, wishes are not worn.
  readonly wishes?: {
    get(id: string): Promise<{ readonly name: string; readonly category: GarmentCategory | null; readonly imageUrl: string | null } | null>;
    imageKey(id: string): string;
  };
  readonly store: MediaObjectStore;
  // FASHN's predictions (ADR 0081): every step's model is a "fashn/" one.
  readonly predictions: ReplicatePredictions;
  readonly now?: () => Date;
  // New pictures allowed per rolling day; TRY_ON_POLICY.dailyLimit unless given (null: no limit).
  readonly dailyLimit?: number | null;
  // New pictures allowed per rolling day across the whole site; TRY_ON_POLICY.siteDailyLimit unless given.
  readonly siteDailyLimit?: number | null;
  // Each body's mannequin (ADR 0054); the default body's only, unless given.
  readonly mannequins?: MannequinSource;
  // The member's points (ADR 0082): when given, each new look is paid for in points; when left out
  // (a member the owner lets try on freely), it is not.
  readonly points?: { balance(): Promise<{ readonly total: number }> } | null;
}

const LOOK_PART = /^[a-z]+:((?:garment|wish)_[0-9a-f-]{36})@/;

export function createTryOnService(dependencies: TryOnServiceDependencies) {
  const { workspaceId, tryOns, garments, media, store, predictions } = dependencies;
  const mannequins = dependencies.mannequins ?? defaultMannequinOnly;
  // The body a look is dressed on is named in its key.
  const mannequinOf = (key: string) => mannequins(bodyIdOfKey(key));
  const now = dependencies.now ?? (() => new Date());
  const dailyLimit = dependencies.dailyLimit === undefined ? TRY_ON_POLICY.dailyLimit : dependencies.dailyLimit;
  const siteDailyLimit = dependencies.siteDailyLimit === undefined ? TRY_ON_POLICY.siteDailyLimit : dependencies.siteDailyLimit;
  const points = dependencies.points ?? null;
  const dayAgo = () => new Date(now().getTime() - 24 * 60 * 60 * 1000);
  // Whether the site has made its new pictures for the day.
  const siteClosed = async () => siteDailyLimit !== null && await tryOns.countAllSince(dayAgo()) >= siteDailyLimit;
  const prefix = (id: string) => `workspaces/${workspaceId}/try-on/${id}`;
  const progress = (plan: TryOnPlan, step: number) => ({ step, steps: plan.steps.length });

  async function planFor(garmentIds: readonly string[], side: TryOnSide, body: string, preview = false): Promise<TryOnPlan | null> {
    const unique = [...new Set(garmentIds)];
    const wished = dependencies.wishes;
    const wishPieces = wished
      ? (await Promise.all(unique.filter((id) => id.startsWith("wish_")).map(async (id) => {
          const wish = await wished.get(id);
          return wish?.imageUrl && wish.category && TRY_ON_CATEGORIES.has(wish.category)
            ? [{ id, category: wish.category, name: wish.name, color: null, material: null, imageKey: wished.imageKey(id) }]
            : [];
        }))).flat()
      : [];
    const found = (await Promise.all(unique.filter((id) => !id.startsWith("wish_")).map((id) => garments.getById(id))))
      .filter((garment): garment is CurrentMemberGarment => garment !== null && TRY_ON_CATEGORIES.has(garment.category));
    const images = await media.listGarmentImages(found.map((garment) => garment.id));
    return planTryOn([...found.flatMap((garment) => {
      // The back is turned from the front picture, so both are keyed by the pieces' front images.
      const imageKey = images.get(garment.id)?.front?.storageKey;
      return imageKey
        ? [{
            id: garment.id,
            category: garment.category,
            subcategory: garment.subcategory,
            name: garment.name,
            color: garment.color,
            material: garment.material,
            imageKey,
            measurements: garment.measurements,
          }]
        : [];
    }), ...wishPieces], side, { id: body }, { preview });
  }

  // Each look starts from the light mannequin (ADR 0057); the back from the bare back one.
  const baseFor = (side: TryOnSide, mannequin: BodyMannequin) => (side === "back" ? mannequin.back : mannequin.front);
  const sideOf = (lookKey: string): TryOnSide => (isBackKey(lookKey) ? "back" : "front");

  // The finished front picture of these pieces, which the back view is turned from.
  async function frontPicture(garmentIds: readonly string[], body: string): Promise<Uint8Array | null> {
    const plan = await planFor(garmentIds, "front", body);
    const record = plan ? await tryOns.findByKey(plan.key) : null;
    if (!record || record.status !== "ready" || !record.storageKey) return null;
    return referenceJpeg(await store.read(record.storageKey));
  }

  const decoded = new Map<string, Promise<Picture>>();
  const mannequinPicture = (mannequin: BodyMannequin) => {
    let picture = decoded.get(mannequin.id);
    if (!picture) decoded.set(mannequin.id, (picture = decodePicture(mannequin.front)));
    return picture;
  };

  // Where a piece's front is open, as kept beside its image (ADR 0053 addendum; the close-up's marks,
  // else the first ones): null when never looked for.
  async function openingOf(imageKey: string): Promise<Uint8Array | null> {
    for (const key of [openingKeyOf(imageKey), roughOpeningKeyOf(imageKey)]) {
      if (key && await store.stat(key)) return store.read(key);
    }
    return null;
  }

  // The plan's clothing laid on the mannequin, and the composite of it (ADR 0052).
  async function layOn(plan: TryOnPlan): Promise<{ readonly laid: LaidLook; readonly composite: Picture }> {
    const step = plan.steps[0];
    if (step?.kind !== "lay") throw new Error("The look is not laid on");
    const mannequin = await mannequinOf(plan.key);
    const laid = await layLook(await Promise.all(step.pieces.map(async (piece) => ({
      kind: piece.kind,
      measurements: piece.measurements,
      image: await store.read(piece.imageKey),
      // Trousers and skirts have no front opening at the neck.
      opening: piece.kind === "trousers" || piece.kind === "skirt" ? null : await openingOf(piece.imageKey),
    }))), mannequin.profile);
    return { laid, composite: compose(await mannequinPicture(mannequin), laid.layers, laid.arms) };
  }

  async function startStep(step: TryOnStep, current: Uint8Array, front?: Uint8Array | null): Promise<string> {
    if (step.kind === "lay") throw new Error("Laying on is the preview's, not a step of a picture");
    if (step.kind === "cutout") {
      return predictions.start({ model: FASHN_CUTOUT_MODEL, input: { image: toDataUri(current) } });
    }
    if (step.kind === "turn") {
      if (!front) throw new Error("The front picture is missing");
      return predictions.start({ model: FASHN_EDIT_MODEL, input: { image: toDataUri(front), prompt: turnPrompt(), ...FASHN_SETTINGS } });
    }
    return predictions.start({
      model: FASHN_TRY_ON_MODEL,
      input: {
        model_image: toDataUri(current),
        product_image: toDataUri(await garmentInput(await store.read(step.imageKey))),
        prompt: tryOnPrompt(step),
        ...FASHN_SETTINGS,
      },
    });
  }

  async function view(record: TryOnRecord, plan: TryOnPlan | null): Promise<TryOnView> {
    if (record.status === "ready" && record.storageKey) {
      const urls = await store.createSignedReadUrls([record.storageKey], TRY_ON_POLICY.readUrlSeconds);
      const imageUrl = urls.get(record.storageKey);
      if (imageUrl) return { status: "ready", id: record.id, imageUrl };
    }
    if (record.status === "processing") {
      return { status: "processing", id: record.id, ...(plan ? progress(plan, record.step) : { step: record.step, steps: record.step + 1 }) };
    }
    return { status: "failed", id: record.id };
  }

  async function failed(record: TryOnRecord, error: unknown): Promise<TryOnView> {
    // Logged without image data or keys, like the upload fallbacks.
    console.warn("Try-on failed:", (error as Error)?.name, (error as Error)?.message);
    await tryOns.fail(record.id);
    return { status: "failed", id: record.id };
  }

  return {
    // The look laid flat on a body, unshaded (ADR 0054): what a slider shows when let go, and the free
    // preview. No model, nothing kept or counted; null when the look is not laid on by code (a dress, or
    // sizes missing).
    // The member's finished mannequin looks, newest first (Photos → Mannequin looks). Photo try-ons
    // (keys starting "photo") are listed by the photo try-on service.
    async looks(limit = SAVED_PHOTOS_LIMIT): Promise<readonly SavedPhoto[]> {
      // Photo try-ons and look videos (ADR 0103) are listed by their own services.
      const records = (await tryOns.listReadyExcept(["photo", "video", "own1|", "scene1|"], limit))
        .filter((record) => record.storageKey?.startsWith(`workspaces/${workspaceId}/`));
      const urls = await store.createSignedReadUrls(records.map((record) => record.storageKey as string), TRY_ON_POLICY.readUrlSeconds);
      return records.flatMap((record) => {
        const imageUrl = urls.get(record.storageKey as string);
        if (!imageUrl) return [];
        const garmentIds = lookKeyBody(record.lookKey).split("+")
          .map((part) => LOOK_PART.exec(part)?.[1]).filter((value): value is string => Boolean(value));
        return [{ id: record.id, imageUrl, createdAt: record.updatedAt.toISOString(), garmentIds, side: sideOf(record.lookKey) }];
      });
    },

    // Deletes a finished mannequin look's picture; the look is made again (and paid for) when next
    // asked for. A front takes its back with it, since the back was turned from it.
    async forget(id: string): Promise<boolean> {
      const record = await tryOns.getById(id);
      // A picture already set aside (deleted, or made again) is not the look's any more.
      if (!record || record.status !== "ready" || record.lookKey.startsWith("photo") || record.lookKey.startsWith("video") || record.lookKey.startsWith("retired:")) return false;
      const keys = sideOf(record.lookKey) === "front" ? [record.lookKey, `${BACK_KEY_PREFIX}${record.lookKey}`] : [record.lookKey];
      for (const key of keys) {
        const picture = await tryOns.retire(key);
        if (picture) await store.remove([picture]).catch(() => undefined);
      }
      return true;
    },

    async preview(garmentIds: readonly string[], body: BodySpec | null): Promise<Uint8Array | null> {
      const plan = await planFor(garmentIds, "front", bodyId(body), true);
      if (plan?.steps[0]?.kind !== "lay") return null;
      const { laid, composite } = await layOn(plan);
      // Cut out like the finished picture: the mannequin and what is laid on it, on nothing.
      const { body: outline } = await mannequinMasks((await mannequinOf(plan.key)).profile);
      const alpha = Uint8Array.from(outline.data);
      for (const layer of laid.layers) for (let p = 0; p < alpha.length; p += 1) if (layer.alpha[p] > 0) alpha[p] = 1;
      return encodeCutout(composite, alpha);
    },

    // What exists for this look, without starting anything (Model shows saved looks this way).
    async peek(garmentIds: readonly string[], side: TryOnSide = "front", body: BodySpec | null = null): Promise<TryOnView> {
      const plan = await planFor(garmentIds, side, bodyId(body));
      if (!plan) return { status: "nothing-to-wear" };
      const record = await tryOns.findByKey(plan.key);
      if (record && record.status !== "failed") return view(record, plan);
      if (side === "back" && !(await frontPicture(garmentIds, bodyId(body)))) return { status: "front-first" };
      const remaining = dailyLimit === null ? null : Math.max(0, dailyLimit - await tryOns.countSince(dayAgo()));
      // A member with tries left learns the site is closed for the day rather than seeing a button
      // that would only say so after a press.
      if (remaining !== 0 && await siteClosed()) return { status: "site-closed" };
      const cost = points ? planCost(plan) : null;
      const balance = points ? (await points.balance()).total : null;
      return { status: "not-started", remaining, limit: dailyLimit, cost, balance };
    },

    // Makes a finished picture again (the member found it off): counts as a new try-on. Redoing the
    // front sets its back aside too, since the back is turned from the front.
    async redo(garmentIds: readonly string[], side: TryOnSide = "front", body: BodySpec | null = null): Promise<TryOnView> {
      const plan = await planFor(garmentIds, side, bodyId(body));
      if (!plan) return { status: "nothing-to-wear" };
      const record = await tryOns.findByKey(plan.key);
      if (record?.status === "ready") {
        // Checked before anything is set aside, so a member over the limit keeps their picture.
        if (dailyLimit !== null && await tryOns.countSince(dayAgo()) >= dailyLimit) return { status: "quota-exceeded" };
        if (await siteClosed()) return { status: "site-closed" };
        if (points) {
          const balance = (await points.balance()).total;
          if (balance < planCost(plan)) return { status: "points-short", cost: planCost(plan), balance };
        }
        const keys = side === "front" ? [plan.key, `${BACK_KEY_PREFIX}${plan.key}`] : [plan.key];
        for (const key of keys) {
          const picture = await tryOns.retire(key);
          if (picture) await store.remove([picture]).catch(() => undefined);
        }
      }
      return this.start(garmentIds, side, body);
    },

    // Shows a kept picture, or starts dressing the look if the daily limit allows.
    async start(garmentIds: readonly string[], side: TryOnSide = "front", body: BodySpec | null = null): Promise<TryOnView> {
      const plan = await planFor(garmentIds, side, bodyId(body));
      if (!plan) return { status: "nothing-to-wear" };
      const front = side === "back" ? await frontPicture(garmentIds, bodyId(body)) : null;
      if (side === "back" && !front && !(await tryOns.findByKey(plan.key))) return { status: "front-first" };
      const claim = await tryOns.claim(plan.key, {
        member: dailyLimit ?? Number.POSITIVE_INFINITY,
        site: siteDailyLimit ?? Number.POSITIVE_INFINITY,
        ...(points ? { cost: planCost(plan), at: now() } : {}),
      }, dayAgo());
      if (claim.kind === "quota-exceeded") return { status: "quota-exceeded" };
      if (claim.kind === "points-short") return { status: "points-short", cost: planCost(plan), balance: claim.balance };
      if (claim.kind === "site-closed") return { status: "site-closed" };
      if (claim.kind === "existing") return view(claim.record, plan);
      try {
        const mannequin = await mannequinOf(plan.key);
        const predictionId = await startStep(plan.steps[0], baseFor(side, mannequin), front);
        await tryOns.advance(claim.record.id, null, { step: 0, predictionId, storageKey: null });
        return { status: "processing", id: claim.record.id, ...progress(plan, 0) };
      } catch (error) {
        return failed(claim.record, error);
      }
    },

    // Checks the running step; when it is done, keeps its picture and starts the next one.
    async advance(id: string): Promise<TryOnView | null> {
      const record = await tryOns.getById(id);
      if (!record || /^photo(?:1|2-white-studio)\|/.test(record.lookKey) || record.lookKey.startsWith("video")) return null;
      const side = sideOf(record.lookKey);
      const ids = lookKeyBody(record.lookKey)
        .split("+").map((part) => LOOK_PART.exec(part)?.[1]).filter((value): value is string => Boolean(value));
      const body = bodyIdOfKey(record.lookKey);
      const plan = record.status === "processing" ? await planFor(ids, side, body) : null;
      if (record.status !== "processing") return view(record, plan);
      try {
        // A photo replaced since the request means this look can no longer be finished as asked.
        if (!plan || plan.key !== record.lookKey) throw new Error("The look changed");
        if (now().getTime() - record.updatedAt.getTime() > TRY_ON_POLICY.stalledAfterMs) throw new Error("The look stalled");
        const step = plan.steps[record.step];
        // Network trouble and throttling are retried on the next poll instead of failing the look.
        const transient = (error: unknown) => {
          console.warn("Try-on step will be retried:", (error as Error)?.name, (error as Error)?.message);
          return view(record, plan);
        };
        if (!record.predictionId) {
          const mannequin = await mannequinOf(plan.key);
          const current = record.storageKey ? await store.read(record.storageKey) : baseFor(side, mannequin);
          let predictionId: string;
          try {
            predictionId = await startStep(step, current, side === "back" ? await frontPicture(ids, body) : null);
          } catch (error) {
            return transient(error);
          }
          await tryOns.advance(id, null, { step: record.step, predictionId, storageKey: record.storageKey });
          return view({ ...record, predictionId }, plan);
        }
        let output: Uint8Array;
        try {
          const state = await predictions.check(record.predictionId);
          if (state.status === "running") return view(record, plan);
          if (state.status === "failed") throw new Error("A try-on step failed");
          output = await predictions.download(state.output);
        } catch (error) {
          if (error instanceof Error && error.message === "A try-on step failed") throw error;
          return transient(error);
        }
        if (step.kind === "cutout") {
          const key = `${prefix(id)}/result.webp`;
          await store.write(key, await finishedPicture(output), "image/webp");
          const moved = await tryOns.advance(id, record.predictionId, {
            step: record.step, predictionId: null, storageKey: key, status: "ready",
          });
          if (moved && record.storageKey) await store.remove([record.storageKey]).catch(() => undefined);
          return view({ ...record, status: "ready", storageKey: key }, plan);
        }

        const mannequin = await mannequinOf(plan.key);
        // FASHN keeps the mannequin's head (ADR 0057): nothing is pasted back.
        const picture = await stepPicture(output, { restoreHead: false, mannequin });
        const key = `${prefix(id)}/step-${record.step}.jpg`;
        await store.write(key, picture, "image/jpeg");
        const nextStep = record.step + 1;
        // If the next step cannot start now, the picture is kept and the next poll starts it.
        const front = side === "back" ? await frontPicture(ids, body).catch(() => null) : null;
        const predictionId = await startStep(plan.steps[nextStep], picture, front).catch(() => null);
        const moved = await tryOns.advance(id, record.predictionId, { step: nextStep, predictionId, storageKey: key });
        if (moved && record.storageKey && record.storageKey !== key) {
          await store.remove([record.storageKey]).catch(() => undefined);
        }
        return { status: "processing", id, ...progress(plan, nextStep) };
      } catch (error) {
        return failed(record, error);
      }
    },
  };
}

export type TryOnService = ReturnType<typeof createTryOnService>;
