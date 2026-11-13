import sharp from "sharp";

import type {
  CurrentMemberGarment,
  CurrentMemberGarmentRepository,
} from "@/features/garments/repositories/current-member-garment-repository";
import type { CurrentMemberGarmentMediaRepository } from "@/features/media/repositories/current-member-garment-media-repository";
import { decodePicture, encodeCutout, encodePicture, layLook, type LaidLook } from "@/features/try-on/layering/look";
import { mannequinMasks } from "@/features/try-on/layering/mannequin";
import { alignment, compose, SHADE_ALIGNED, shadingFrom, type Picture } from "@/features/try-on/layering/shade";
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
  planTryOn,
  TRY_ON_CATEGORIES,
  type TryOnPlan,
  type TryOnSide,
  type TryOnStep,
} from "@/features/try-on/try-on-plan";
import { openingKeyOf, openingPng, openingRect, roughOpeningKeyOf } from "@/lib/server/media/front-opening";
import { closeUpBox, OPENING_MODEL, openingInput, readOpening, type Box } from "@/lib/server/media/front-opening-model";
import { bodyId, bodyIdOfKey } from "@/features/try-on/body/body-key";
import type { BodySpec } from "@/features/try-on/body/body-model";
import { defaultMannequinOnly, type BodyMannequin, type MannequinSource } from "@/features/try-on/server/mannequin-pictures";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import { REPLICATE_BACKGROUND_MODEL_VERSION } from "@/lib/server/media/replicate-background-remover";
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
): { readonly daily: number | null; readonly site: number | null } {
  const email = viewer.email?.trim().toLowerCase();
  const unlimited = (environment.TRY_ON_UNLIMITED_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  if (email && viewer.emailVerified === true && unlimited.includes(email)) return { daily: null, site: null };
  return { daily: tryOnDailyLimit(environment), site: tryOnSiteDailyLimit(environment) };
}

export const TRY_ON_POLICY = {
  // Reused pictures and failed attempts do not count; null is no limit.
  dailyLimit: tryOnDailyLimit(),
  siteDailyLimit: tryOnSiteDailyLimit(),
  readUrlSeconds: 60 * 60,
  // A look that has not moved on for this long is given up (a model or the network kept failing).
  stalledAfterMs: 10 * 60 * 1000,
} as const;

// Tops and bottoms are put on by FASHN Try-On Max (ADR 0057): it kept the mannequin and the cut where the
// image models redrew them; balanced mode, about 30 s and US$0.15 a step. One garment a step.
export const FASHN_TRY_ON_MODEL = "fashn/tryon-max";
export const FASHN_TRY_ON_PROMPT = "try on the garment to the mannequin";
// Without FASHN's key: cuuupid/idm-vton (CC BY-NC-SA 4.0, coursework only), pinned as in tryon.py;
// about US$0.02 a step.
export const IDM_VTON_VERSION = "0513734a452173b8173e907e3a59d19a36266e55b48528559432bd21c7d7e985";
// Dresses, outerwear, shoes, bags and accessories are put on by an image model (ADR 0024, 0026):
// nano-banana-2-lite since 2026-11-01 (ADR 0056), which kept colours, prints, collars and lengths
// closer than google/nano-banana in 5 of 8 side-by-side tests, a little faster and cheaper (about
// US$0.034 an image).
export const LAYER_MODEL = "google/nano-banana-2-lite";
// A sleeveless piece of outerwear uses the stronger model (see try-on-plan.ts).
export const STRONG_LAYER_MODEL = "google/nano-banana-pro";
export const layerPrompt = (garment: string) =>
  `Dress the faceless white display mannequin in the first image in the ${garment} shown in the second `
  + "image, worn OPEN and layered OVER its current outfit, so what it wears underneath stays visible at "
  + "the front between the open panels. Match the garment's exact colour, fabric, cut, length, lapels and "
  + "pockets from the second image. Both arms are fully inside both sleeves and the garment hangs "
  + "symmetrically from both shoulders. Keep everything else identical to the first image: the mannequin, its "
  + "pose, its head, the clothing underneath, its feet, the grey background, lighting, framing and "
  + "camera. Photorealistic e-commerce photo.";
// Dresses: IDM-VTON's dress region ends near the knee, so maxi dresses came out short. The photo,
// not the name, decides the shape: a "Column Dress" with a mermaid hem came out as a straight column
// when the name led (2026-10-23, tested offline twice with the new wording).
export const dressPrompt = (dress: string) =>
  "Dress the faceless white display mannequin in the first image in the dress shown in the second "
  + `image (${dress}), worn on its bare body. The second image decides its shape: copy `
  + "its exact silhouette, how its skirt widens or narrows toward the hem, its hem shape and its full "
  + "length, its neckline, colour, fabric and drape. Do not straighten, shorten or restyle it. "
  + "Keep everything else identical to the first image: "
  + "the mannequin's white arms, hands and bare feet, its pose, its head, the grey background, "
  + "lighting, framing and camera. Photorealistic e-commerce photo.";
// Shoes go on last, onto the mannequin's bare feet (owner's choice D, 2026-10-16).
export const shoePrompt = (shoes: string) =>
  `Put the ${shoes} shown in the second image on the bare feet of the faceless white display mannequin `
  + "in the first image, worn as a pair, one shoe on each foot, with any trouser hems falling naturally "
  + "over them. Match the shoes' exact colour, material and shape from the second image. Keep everything "
  + "else identical to the first image: the mannequin, its pose, its head, all of its clothing, the grey "
  + "background, lighting, framing and camera. Photorealistic e-commerce photo.";

// Bags and accessories, last, each worn as its kind is (ADR 0047). Every wording was tested offline
// (2026-10-23) on a dress look and a coat-and-trousers look; a bag held "in the hand" or "on the
// shoulder" without a place bent the arm across the clothes, and a backpack went on the chest until
// told it sits behind the body.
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
export const itemPrompt = (item: string, description: string) =>
  `Add the item shown in the second image (${description}) to the first image: ${WORN_AS[item] ?? WORN_AS.tote}. `
  + "The arms keep exactly the same pose as in the first image unless the item must sit on the hands. Match the "
  + "item's exact shape, colour and material from the second image, at a realistic size for the body. Keep "
  + "everything else identical to the first image: the mannequin, its pose, its head, all of its clothing and "
  + "shoes, the grey background, lighting, framing and camera. Photorealistic e-commerce photo.";

const PROMPTS = { dress: dressPrompt, outerwear: layerPrompt, footwear: shoePrompt } as const;

// The back view (ADR 0041) turns the finished front around in one step. Tested 2026-10-21 on the
// demo coat look: with only the front picture and the bare back mannequin as inputs, the coat's
// and trousers' hems stayed within about 1 % of the front; adding the pieces' back photos
// confused the model (a collage, a coat open at the back). nano-banana-pro held lengths best.
export const TURN_MODEL = "google/nano-banana-pro";
export const turnPrompt = () =>
  "The first image shows a faceless white display mannequin wearing an outfit, seen from the front. Turn it "
  + "around: show the very same mannequin wearing the very same outfit seen from directly behind, posed like the "
  + "bare mannequin from behind in the second image, at the same size and position in the frame. Every garment "
  + "stays exactly as long as in the first image: the coat's hem at the same height on the legs, the trousers "
  + "ending at the same height above the feet, the sleeves ending at the same point. Each garment's back is "
  + "closed and plain where it is not shown, like a real garment seen from behind. The feet stay exactly as in "
  + "the first image (bare, or in the same shoes), standing flat on the floor with both heels down, never on "
  + "tiptoe. There is no stand, rod, pole, base plate or any other object under or around the mannequin. Do not "
  + "add labels, logos or text. Same light grey background, lighting and camera. Photorealistic e-commerce photo.";

// Laid-on looks (ADR 0052): flux-canny-dev draws the look afresh from the composite's edges, and only
// its light and shade are kept (about US$0.025). Settings as in real_experiment.py's shade().
export const SHADE_MODEL = "black-forest-labs/flux-canny-dev";
export const shadePrompt = (description: string) =>
  `A studio photo of a featureless white mannequin standing facing forward, wearing ${description}, on a `
  + "light grey background, soft even light, realistic fabric with natural folds.";

// Where a look is, as the member sees it: a laid-on look counts its own steps, and one that fell back
// counts the fallback's.
export function progressOf(plan: TryOnPlan, step: number): { readonly step: number; readonly steps: number } {
  if (plan.fallback === undefined) return { step, steps: plan.steps.length };
  return step < plan.fallback
    ? { step, steps: plan.fallback }
    : { step: step - plan.fallback, steps: plan.steps.length - plan.fallback };
}

export type TryOnView =
  | { readonly status: "processing"; readonly id: string; readonly step: number; readonly steps: number }
  | { readonly status: "ready"; readonly id: string; readonly imageUrl: string }
  | { readonly status: "failed"; readonly id: string }
  // Never asked for (or only failed so far): `remaining` of `limit` new try-ons are left today
  // (both null when there is no limit).
  | { readonly status: "not-started"; readonly remaining: number | null; readonly limit: number | null }
  | { readonly status: "quota-exceeded" }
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
  readonly store: MediaObjectStore;
  readonly predictions: ReplicatePredictions;
  readonly now?: () => Date;
  // New pictures allowed per rolling day; TRY_ON_POLICY.dailyLimit unless given (null: no limit).
  readonly dailyLimit?: number | null;
  // New pictures allowed per rolling day across the whole site; TRY_ON_POLICY.siteDailyLimit unless given.
  readonly siteDailyLimit?: number | null;
  // Each body's mannequin (ADR 0054); the default body's only, unless given.
  readonly mannequins?: MannequinSource;
  // Whether `predictions` runs FASHN's models: tops and bottoms are then put on by FASHN (ADR 0057).
  readonly fashnTryOn?: boolean;
}

const LOOK_PART = /^[a-z]+:(garment_[0-9a-f-]{36})@/;

export function createTryOnService(dependencies: TryOnServiceDependencies) {
  const { workspaceId, tryOns, garments, media, store, predictions } = dependencies;
  const fashnTryOn = dependencies.fashnTryOn ?? false;
  const mannequins = dependencies.mannequins ?? defaultMannequinOnly;
  // The body a look is dressed on is named in its key.
  const mannequinOf = (key: string) => mannequins(bodyIdOfKey(key));
  const now = dependencies.now ?? (() => new Date());
  const dailyLimit = dependencies.dailyLimit === undefined ? TRY_ON_POLICY.dailyLimit : dependencies.dailyLimit;
  const siteDailyLimit = dependencies.siteDailyLimit === undefined ? TRY_ON_POLICY.siteDailyLimit : dependencies.siteDailyLimit;
  const dayAgo = () => new Date(now().getTime() - 24 * 60 * 60 * 1000);
  // Whether the site has made its new pictures for the day.
  const siteClosed = async () => siteDailyLimit !== null && await tryOns.countAllSince(dayAgo()) >= siteDailyLimit;
  const prefix = (id: string) => `workspaces/${workspaceId}/try-on/${id}`;

  async function planFor(garmentIds: readonly string[], side: TryOnSide, body: string): Promise<TryOnPlan | null> {
    const found = (await Promise.all([...new Set(garmentIds)].map((id) => garments.getById(id))))
      .filter((garment): garment is CurrentMemberGarment => garment !== null && TRY_ON_CATEGORIES.has(garment.category));
    const images = await media.listGarmentImages(found.map((garment) => garment.id));
    return planTryOn(found.flatMap((garment) => {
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
    }), side, { id: body }, { fashn: fashnTryOn });
  }

  // ADR 0026's steps start from the darker-backed mannequin, on which IDM-VTON finds a person (ADR 0053);
  // FASHN's from the light one, like a laid-on look (ADR 0057).
  const baseFor = (side: TryOnSide, mannequin: BodyMannequin) =>
    side === "back" ? mannequin.back : fashnTryOn ? mannequin.front : mannequin.classic;
  const sideOf = (lookKey: string): TryOnSide => (isBackKey(lookKey) ? "back" : "front");

  // The finished front picture of these pieces, which the back view is matched to.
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

  // Where a piece's front is open, as kept beside its image (the close-up's marks, else the first
  // ones): null when never looked for.
  async function openingOf(imageKey: string): Promise<Uint8Array | null> {
    for (const key of [openingKeyOf(imageKey), roughOpeningKeyOf(imageKey)]) {
      if (key && await store.stat(key)) return store.read(key);
    }
    return null;
  }

  // A top of this look whose open front is not known yet, and the pass it waits for (ADR 0053 addendum).
  async function pendingOpening(plan: TryOnPlan): Promise<{ readonly imageKey: string; readonly closeUp: boolean } | null> {
    const step = plan.steps[0];
    if (step?.kind !== "lay") return null;
    for (const piece of step.pieces) {
      const [final, rough] = [openingKeyOf(piece.imageKey), roughOpeningKeyOf(piece.imageKey)];
      if (piece.kind === "trousers" || !final || !rough || await store.stat(final)) continue;
      return { imageKey: piece.imageKey, closeUp: Boolean(await store.stat(rough)) };
    }
    return null;
  }

  // The close-up around a piece's first marks.
  async function closeUpOf(imageKey: string, width: number, height: number): Promise<Box | null> {
    const rough = roughOpeningKeyOf(imageKey);
    const rect = rough ? await openingRect(await store.read(rough)) : null;
    return rect ? closeUpBox(rect, width, height) : null;
  }

  async function startOpening(pending: { readonly imageKey: string; readonly closeUp: boolean }): Promise<string> {
    const image = await store.read(pending.imageKey);
    const { width = 0, height = 0 } = await sharp(image).metadata();
    const box = pending.closeUp ? await closeUpOf(pending.imageKey, width, height) : null;
    if (pending.closeUp && !box) throw new Error("No first marks to look closer at");
    return predictions.start({ model: OPENING_MODEL, input: await openingInput(image, box ?? undefined) });
  }

  // A pass's answer came back: the first marks are kept (or the front kept as closed), the close-up's
  // replace them; then the next top, or the look is laid on. A failed or unreadable answer lays this
  // look on without looking further; the next look with the piece tries again.
  async function opened(record: TryOnRecord, plan: TryOnPlan): Promise<TryOnView> {
    const state = await predictions.check(record.predictionId ?? "", "text");
    if (state.status === "running") return view(record, plan);
    const pending = await pendingOpening(plan);
    const next = { ...record, predictionId: null };
    if (!pending || state.status !== "succeeded") {
      if (state.status === "failed") console.warn("Try-on opening skipped: the model failed");
      return lay(next, plan, record.predictionId, false);
    }
    const image = await store.read(pending.imageKey);
    const { width = 0, height = 0 } = await sharp(image).metadata();
    const [final, rough] = [openingKeyOf(pending.imageKey) ?? "", roughOpeningKeyOf(pending.imageKey) ?? ""];
    const box = pending.closeUp ? await closeUpOf(pending.imageKey, width, height) : null;
    const found = readOpening(state.output, width, height, box ?? undefined);
    if (found === null) {
      console.warn("Try-on opening skipped: the answer could not be read");
      return lay(next, plan, record.predictionId, false);
    }
    if (found === "closed") await store.write(final, await openingPng(null, width, height), "image/png");
    else await store.write(pending.closeUp ? final : rough, await openingPng(found, width, height), "image/png");
    return lay(next, plan, record.predictionId);
  }

  // The plan's clothing laid on the mannequin, and the composite of it (ADR 0052). Made again for each
  // step that needs it rather than stored: it is the same every time for the same key.
  async function layOn(plan: TryOnPlan): Promise<{ readonly laid: LaidLook; readonly composite: Picture }> {
    const step = plan.steps[0];
    if (step?.kind !== "lay") throw new Error("The look is not laid on");
    const mannequin = await mannequinOf(plan.key);
    const laid = await layLook(await Promise.all(step.pieces.map(async (piece) => ({
      kind: piece.kind,
      measurements: piece.measurements,
      image: await store.read(piece.imageKey),
      opening: piece.kind === "trousers" ? null : await openingOf(piece.imageKey),
    }))), mannequin.profile);
    return { laid, composite: compose(await mannequinPicture(mannequin), laid.layers, laid.arms) };
  }

  async function startStep(step: TryOnStep, current: Uint8Array, mannequin: BodyMannequin, front?: Uint8Array | null): Promise<string> {
    if (step.kind === "lay") throw new Error("Laying on is not a model step");
    if (step.kind === "shade") {
      return predictions.start({
        model: SHADE_MODEL,
        input: {
          control_image: toDataUri(current, "image/png"),
          prompt: shadePrompt(step.description),
          guidance: 30,
          num_inference_steps: 28,
          seed: step.seed,
          megapixels: "match_input",
          output_format: "png",
        },
      });
    }
    if (step.kind === "cutout") {
      return predictions.start({
        version: REPLICATE_BACKGROUND_MODEL_VERSION,
        input: { image: toDataUri(current), format: "png" },
      });
    }
    if (step.kind === "turn") {
      if (!front) throw new Error("The front picture is missing");
      return predictions.start({
        model: TURN_MODEL,
        input: {
          prompt: turnPrompt(),
          image_input: [toDataUri(front), toDataUri(current)],
          aspect_ratio: "match_input_image",
          resolution: "1K",
          output_format: "jpg",
        },
      });
    }
    const garment = toDataUri(await garmentInput(await store.read(step.imageKey)));
    if (step.kind === "layer") {
      return predictions.start({
        model: step.strong ? STRONG_LAYER_MODEL : LAYER_MODEL,
        input: {
          prompt: step.wear === "bag" || step.wear === "accessory"
            ? itemPrompt(step.item ?? "tote", step.description)
            : PROMPTS[step.wear](step.description),
          image_input: [toDataUri(current), garment],
          aspect_ratio: "match_input_image",
          ...(step.strong ? { resolution: "1K" } : {}),
          output_format: "jpg",
        },
      });
    }
    if (fashnTryOn) {
      return predictions.start({
        model: FASHN_TRY_ON_MODEL,
        input: {
          model_image: toDataUri(current),
          product_image: garment,
          prompt: FASHN_TRY_ON_PROMPT,
          generation_mode: "balanced",
          resolution: "1k",
          output_format: "jpeg",
          seed: 42,
        },
      });
    }
    return predictions.start({
      version: IDM_VTON_VERSION,
      input: {
        human_img: toDataUri(current),
        garm_img: garment,
        garment_des: step.description,
        category: step.region,
        // The region, drawn from the mannequin's profile: IDM-VTON's own looks for clothes to replace, and
        // the mannequin wears none (ADR 0053). Trousers end at the ankle instead of pooling over the feet.
        mask_img: toDataUri(step.region === "lower_body" ? mannequin.lowerMask : mannequin.upperMask, "image/png"),
        crop: false,
        steps: 30,
        seed: 42,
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
      return { status: "processing", id: record.id, ...(plan ? progressOf(plan, record.step) : { step: record.step, steps: record.step + 1 }) };
    }
    return { status: "failed", id: record.id };
  }

  // Moves the look to `step`, starting it from `picture` (stored under `key`, or the bare mannequin when
  // null); a step that cannot start now is started by the next poll.
  async function moveTo(record: TryOnRecord, plan: TryOnPlan, expected: string | null, step: number, picture: Uint8Array | null, key: string | null): Promise<TryOnView> {
    const mannequin = await mannequinOf(plan.key);
    const predictionId = await startStep(plan.steps[step], picture ?? baseFor("front", mannequin), mannequin).catch(() => null);
    const moved = await tryOns.advance(record.id, expected, { step, predictionId, storageKey: key });
    if (moved && record.storageKey && record.storageKey !== key) await store.remove([record.storageKey]).catch(() => undefined);
    return { status: "processing", id: record.id, ...progressOf(plan, step) };
  }

  // A laid-on look: the composite is made here and kept as step 0's picture, and the first shading
  // starts from it. A piece that cannot be laid on sends the look to ADR 0026's steps, in the same record.
  // First, while a top's open front is not known, step 0 waits for the model that marks it (`opened`).
  async function lay(record: TryOnRecord, plan: TryOnPlan, expected: string | null, lookForOpenings = true): Promise<TryOnView> {
    const pending = lookForOpenings ? await pendingOpening(plan).catch(() => null) : null;
    if (pending) {
      const predictionId = await startOpening(pending).catch((error) => {
        console.warn("Try-on opening skipped:", (error as Error)?.name, (error as Error)?.message);
        return null;
      });
      if (predictionId) {
        await tryOns.advance(record.id, expected, { step: 0, predictionId, storageKey: record.storageKey });
        return { status: "processing", id: record.id, ...progressOf(plan, 0) };
      }
    }
    let composite: Uint8Array;
    try {
      composite = await encodePicture((await layOn(plan)).composite, "png");
    } catch (error) {
      console.warn("Try-on laying on failed, using the image models:", (error as Error)?.name, (error as Error)?.message);
      return moveTo(record, plan, expected, plan.fallback ?? 0, null, null);
    }
    const key = `${prefix(record.id)}/step-0.png`;
    await store.write(key, composite, "image/png");
    return moveTo(record, plan, expected, 1, composite, key);
  }

  // A shading came back (or failed): kept when it lines up with the composite, else the next seed, and
  // after the last one ADR 0026's steps.
  async function shaded(record: TryOnRecord, plan: TryOnPlan, output: Uint8Array | null): Promise<TryOnView> {
    const { laid, composite } = await layOn(plan);
    const model = output ? await decodePicture(output) : null;
    const score = model ? alignment(model, laid.layers) : 0;
    if (!model || score < SHADE_ALIGNED) {
      const next = record.step + 1;
      if (plan.steps[next]?.kind === "shade") {
        const current = record.storageKey ? await store.read(record.storageKey) : await encodePicture(composite, "png");
        return moveTo(record, plan, record.predictionId, next, current, record.storageKey);
      }
      console.warn("Try-on shading did not line up, using the image models:", score.toFixed(2));
      return moveTo(record, plan, record.predictionId, plan.fallback ?? 0, null, null);
    }
    const shading = shadingFrom(model, composite, laid.layers, laid.arms);
    const picture = await encodePicture(compose(await mannequinPicture(await mannequinOf(plan.key)), laid.layers, laid.arms, shading), "jpeg");
    let next = record.step + 1;
    while (plan.steps[next]?.kind === "shade") next += 1;
    const key = `${prefix(record.id)}/step-${record.step}.jpg`;
    await store.write(key, picture, "image/jpeg");
    return moveTo(record, plan, record.predictionId, next, picture, key);
  }

  async function failed(record: TryOnRecord, error: unknown): Promise<TryOnView> {
    // Logged without image data or keys, like the upload fallbacks.
    console.warn("Try-on failed:", (error as Error)?.name, (error as Error)?.message);
    await tryOns.fail(record.id);
    return { status: "failed", id: record.id };
  }

  return {
    // The look laid flat on a body, unshaded (ADR 0054): what a slider shows when let go. No model,
    // nothing kept or counted; null when the look is not laid on by code (a dress, or sizes missing).
    async preview(garmentIds: readonly string[], body: BodySpec | null): Promise<Uint8Array | null> {
      const plan = await planFor(garmentIds, "front", bodyId(body));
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
      return { status: "not-started", remaining, limit: dailyLimit };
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
      }, dayAgo());
      if (claim.kind === "quota-exceeded") return { status: "quota-exceeded" };
      if (claim.kind === "site-closed") return { status: "site-closed" };
      if (claim.kind === "existing") return view(claim.record, plan);
      try {
        if (plan.steps[0].kind === "lay") return await lay(claim.record, plan, null);
        const mannequin = await mannequinOf(plan.key);
        const predictionId = await startStep(plan.steps[0], baseFor(side, mannequin), mannequin, front);
        await tryOns.advance(claim.record.id, null, { step: 0, predictionId, storageKey: null });
        return { status: "processing", id: claim.record.id, ...progressOf(plan, 0) };
      } catch (error) {
        return failed(claim.record, error);
      }
    },

    // Checks the running step; when it is done, keeps its picture and starts the next one.
    async advance(id: string): Promise<TryOnView | null> {
      const record = await tryOns.getById(id);
      if (!record || /^photo(?:1|2-white-studio)\|/.test(record.lookKey)) return null;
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
        if (step.kind === "lay" && record.predictionId) {
          try {
            return await opened(record, plan);
          } catch (error) {
            return transient(error);
          }
        }
        if (!record.predictionId) {
          if (step.kind === "lay") return await lay(record, plan, null);
          const mannequin = await mannequinOf(plan.key);
          const current = record.storageKey ? await store.read(record.storageKey) : baseFor(side, mannequin);
          let predictionId: string;
          try {
            predictionId = await startStep(step, current, mannequin, side === "back" ? await frontPicture(ids, body) : null);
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
          // A shading that failed is redrawn with the next seed, like one that does not line up.
          if (state.status === "failed" && step.kind === "shade") return await shaded(record, plan, null);
          if (state.status === "failed") throw new Error("A try-on step failed");
          output = await predictions.download(state.output);
        } catch (error) {
          if (error instanceof Error && error.message === "A try-on step failed") throw error;
          return transient(error);
        }
        if (step.kind === "shade") return await shaded(record, plan, output);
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
        // IDM-VTON repaints the head with a top; FASHN keeps it (ADR 0057), and pasting it back would
        // double the neck wherever FASHN moved the figure a few pixels.
        const restoreHead = step.kind === "dress" && step.region !== "lower_body" && !fashnTryOn;
        const picture = await stepPicture(output, { restoreHead, mannequin });
        const key = `${prefix(id)}/step-${record.step}.jpg`;
        await store.write(key, picture, "image/jpeg");
        const nextStep = record.step + 1;
        // If the next step cannot start now, the picture is kept and the next poll starts it.
        const front = side === "back" ? await frontPicture(ids, body).catch(() => null) : null;
        const predictionId = await startStep(plan.steps[nextStep], picture, mannequin, front).catch(() => null);
        const moved = await tryOns.advance(id, record.predictionId, { step: nextStep, predictionId, storageKey: key });
        if (moved && record.storageKey && record.storageKey !== key) {
          await store.remove([record.storageKey]).catch(() => undefined);
        }
        return { status: "processing", id, ...progressOf(plan, nextStep) };
      } catch (error) {
        return failed(record, error);
      }
    },
  };
}

export type TryOnService = ReturnType<typeof createTryOnService>;
