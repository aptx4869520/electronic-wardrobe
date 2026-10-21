import type {
  CurrentMemberGarment,
  CurrentMemberGarmentRepository,
} from "@/features/garments/repositories/current-member-garment-repository";
import type { GarmentCategory } from "@/features/garments/types";
import type { CurrentMemberGarmentMediaRepository } from "@/features/media/repositories/current-member-garment-media-repository";
import type { TryOnRecord, TryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import {
  finishedPicture,
  garmentInput,
  lowerBodyMaskPng,
  mannequinBackJpeg,
  mannequinJpeg,
  referenceJpeg,
  stepPicture,
  toDataUri,
} from "@/features/try-on/server/try-on-images";
import {
  isBackKey,
  lookKeyBody,
  planTryOn,
  TRY_ON_CATEGORIES,
  type TryOnPlan,
  type TryOnSide,
  type TryOnStep,
} from "@/features/try-on/try-on-plan";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import { REPLICATE_BACKGROUND_MODEL_VERSION } from "@/lib/server/media/replicate-background-remover";
import type { ReplicatePredictions } from "@/lib/server/media/replicate-predictions";
import type { DepthEstimator } from "@/lib/server/media/depth-estimator";
import { processDepthMap, toDepthInput } from "@/lib/server/media/garment-image-processing";

// Member try-on pictures (ADR 0026). A look is dressed only when the member asks: each request
// either starts the next AI step or reports progress, so no request waits for a model for long;
// the browser keeps asking until the picture is ready. Finished pictures are kept and reused.

export const TRY_ON_POLICY = {
  // New pictures per member per rolling day; null is no limit. Reused pictures and failed attempts
  // do not count. Off while the owner tests (2026-10-20); set to 6 once testing is done.
  dailyLimit: null as number | null,
  readUrlSeconds: 60 * 60,
  // A look that has not moved on for this long is given up (a model or the network kept failing).
  stalledAfterMs: 10 * 60 * 1000,
} as const;

// cuuupid/idm-vton (CC BY-NC-SA 4.0, coursework only), pinned as in tryon.py; about US$0.02 a step.
export const IDM_VTON_VERSION = "0513734a452173b8173e907e3a59d19a36266e55b48528559432bd21c7d7e985";
// Dresses, outerwear and shoes are put on by google/nano-banana (ADR 0024, 0026), about US$0.04 each.
export const LAYER_MODEL = "google/nano-banana";
export const layerPrompt = (garment: string) =>
  `Dress the faceless white display mannequin in the first image in the ${garment} shown in the second `
  + "image, worn OPEN and layered OVER its current outfit, so what it wears underneath stays visible at "
  + "the front between the open panels. Match the garment's exact colour, fabric, cut, length, lapels and "
  + "pockets from the second image. Both arms are fully inside both sleeves and the garment hangs "
  + "symmetrically from both shoulders. Keep everything else identical to the first image: the mannequin, its "
  + "pose, its head, the clothing underneath, its feet, the light grey background, lighting, framing and "
  + "camera. Photorealistic e-commerce photo.";
// Dresses: IDM-VTON's dress region ends near the knee, so maxi dresses came out short.
export const dressPrompt = (dress: string) =>
  `Dress the faceless white display mannequin in the first image in the ${dress} shown in the second `
  + "image, replacing its white tank top and leggings. Match the dress's exact colour, fabric, drape, "
  + "neckline and full length from the second image. Keep everything else identical to the first image: "
  + "the mannequin's white matte arms, hands and bare feet, its pose, its head, the light grey background, "
  + "lighting, framing and camera. Photorealistic e-commerce photo.";
// Shoes go on last, onto the mannequin's bare feet (owner's choice D, 2026-10-16).
export const shoePrompt = (shoes: string) =>
  `Put the ${shoes} shown in the second image on the bare feet of the faceless white display mannequin `
  + "in the first image, worn as a pair, one shoe on each foot, with any trouser hems falling naturally "
  + "over them. Match the shoes' exact colour, material and shape from the second image. Keep everything "
  + "else identical to the first image: the mannequin, its pose, its head, all of its clothing, the light "
  + "grey background, lighting, framing and camera. Photorealistic e-commerce photo.";

const PROMPTS = { dress: dressPrompt, outerwear: layerPrompt, footwear: shoePrompt } as const;

// The back view (ADR 0041): the mannequin seen from behind, dressed piece by piece.
const BACK_WEAR: Record<GarmentCategory, string> = {
  bottoms: "replacing its white leggings, so the back of the waistband, seat, back pockets and hems show",
  tops: "replacing its white tank top, so the back of the neckline, shoulders and back panel show",
  dresses: "replacing its white tank top and leggings, at the dress's full length, so its back shows",
  outerwear: "worn over its current outfit, so the back of the collar, the back panel, any vent and the sleeves show",
  footwear: "on its bare feet as a pair, so the heels and backs of the shoes show",
  accessories: "as it is worn",
};
export const backPrompt = (category: GarmentCategory, garment: string, fromFront: boolean, withFront = false) =>
  `The first image shows a faceless white display mannequin seen from directly behind. Dress it in the ${garment} `
  + `shown in the second image, ${BACK_WEAR[category]}. `
  + (fromFront
    ? "The second image shows the garment's front: dress the mannequin so we see the garment's back, as it would look from behind. "
    : "The second image shows the garment's back: match it exactly. ")
  + (withFront
    ? "The third image shows this same outfit on the same mannequin from the front. Every hem must end at the same "
      + "height as there: the coat's and jacket's length, the trousers' length and whether their hems are cuffed or "
      + "straight, and the sleeve length. Only lengths come from the third image; do not copy its front details. "
    : "")
  + "Match the garment's exact colour, fabric, cut and length. Keep everything else identical to the first image: "
  + "the mannequin seen from behind, the back of its head, its pose, the clothing already on it, its feet, the light "
  + "grey background, lighting, framing and camera. Do not add labels, logos or text. Photorealistic e-commerce photo.";

export type TryOnView =
  | { readonly status: "processing"; readonly id: string; readonly step: number; readonly steps: number }
  | { readonly status: "ready"; readonly id: string; readonly imageUrl: string }
  | { readonly status: "failed"; readonly id: string }
  // Never asked for (or only failed so far): `remaining` of `limit` new try-ons are left today
  // (both null when there is no limit).
  | { readonly status: "not-started"; readonly remaining: number | null; readonly limit: number | null }
  | { readonly status: "quota-exceeded" }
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
  // Depth maps for the dressed figure in AR (ADR 0042). Absent: AR shows rounded thickness only.
  readonly depth?: DepthEstimator | null;
  // New pictures allowed per rolling day; TRY_ON_POLICY.dailyLimit unless given (null: no limit).
  readonly dailyLimit?: number | null;
}

const LOOK_PART = /^[a-z]+:(garment_[0-9a-f-]{36})@/;

export function createTryOnService(dependencies: TryOnServiceDependencies) {
  const { workspaceId, tryOns, garments, media, store, predictions } = dependencies;
  const now = dependencies.now ?? (() => new Date());
  const dailyLimit = dependencies.dailyLimit === undefined ? TRY_ON_POLICY.dailyLimit : dependencies.dailyLimit;
  const prefix = (id: string) => `workspaces/${workspaceId}/try-on/${id}`;

  async function planFor(garmentIds: readonly string[], side: TryOnSide): Promise<TryOnPlan | null> {
    const found = (await Promise.all([...new Set(garmentIds)].map((id) => garments.getById(id))))
      .filter((garment): garment is CurrentMemberGarment => garment !== null && TRY_ON_CATEGORIES.has(garment.category));
    const images = await media.listGarmentImages(found.map((garment) => garment.id));
    return planTryOn(found.flatMap((garment) => {
      const set = images.get(garment.id);
      const back = side === "back" ? set?.back?.storageKey : undefined;
      const imageKey = back ?? set?.front?.storageKey;
      return imageKey
        ? [{
            id: garment.id, category: garment.category, name: garment.name, color: garment.color,
            material: garment.material, imageKey, frontForBack: side === "back" && !back,
          }]
        : [];
    }), side);
  }

  const baseFor = (side: TryOnSide) => (side === "back" ? mannequinBackJpeg() : mannequinJpeg());
  const sideOf = (lookKey: string): TryOnSide => (isBackKey(lookKey) ? "back" : "front");

  // The finished front picture of these pieces, which the back view is matched to.
  async function frontPicture(garmentIds: readonly string[]): Promise<Uint8Array | null> {
    const plan = await planFor(garmentIds, "front");
    const record = plan ? await tryOns.findByKey(plan.key) : null;
    if (!record || record.status !== "ready" || !record.storageKey) return null;
    return referenceJpeg(await store.read(record.storageKey));
  }

  async function startStep(step: TryOnStep, current: Uint8Array, front?: Uint8Array | null): Promise<string> {
    if (step.kind === "cutout") {
      return predictions.start({
        version: REPLICATE_BACKGROUND_MODEL_VERSION,
        input: { image: toDataUri(current), format: "png" },
      });
    }
    const garment = toDataUri(await garmentInput(await store.read(step.imageKey)));
    if (step.kind === "back") {
      return predictions.start({
        model: LAYER_MODEL,
        input: {
          prompt: backPrompt(step.category, step.description, step.frontForBack, Boolean(front)),
          image_input: front ? [toDataUri(current), garment, toDataUri(front)] : [toDataUri(current), garment],
          aspect_ratio: "match_input_image",
          output_format: "jpg",
        },
      });
    }
    if (step.kind === "layer") {
      return predictions.start({
        model: LAYER_MODEL,
        input: {
          prompt: PROMPTS[step.wear](step.description),
          image_input: [toDataUri(current), garment],
          aspect_ratio: "match_input_image",
          output_format: "jpg",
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
        // Trousers end at the ankle instead of pooling over the bare feet.
        ...(step.region === "lower_body" ? { mask_img: toDataUri(lowerBodyMaskPng(), "image/png") } : {}),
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
      return { status: "processing", id: record.id, step: record.step, steps: plan?.steps.length ?? record.step + 1 };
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
    // What exists for this look, without starting anything (Model shows saved looks this way).
    async peek(garmentIds: readonly string[], side: TryOnSide = "front"): Promise<TryOnView> {
      const plan = await planFor(garmentIds, side);
      if (!plan) return { status: "nothing-to-wear" };
      const record = await tryOns.findByKey(plan.key);
      if (record && record.status !== "failed") return view(record, plan);
      if (side === "back" && !(await frontPicture(garmentIds))) return { status: "front-first" };
      if (dailyLimit === null) return { status: "not-started", remaining: null, limit: null };
      const since = new Date(now().getTime() - 24 * 60 * 60 * 1000);
      return { status: "not-started", remaining: Math.max(0, dailyLimit - await tryOns.countSince(since)), limit: dailyLimit };
    },

    // Shows a kept picture, or starts dressing the look if the daily limit allows.
    async start(garmentIds: readonly string[], side: TryOnSide = "front"): Promise<TryOnView> {
      const plan = await planFor(garmentIds, side);
      if (!plan) return { status: "nothing-to-wear" };
      const front = side === "back" ? await frontPicture(garmentIds) : null;
      if (side === "back" && !front && !(await tryOns.findByKey(plan.key))) return { status: "front-first" };
      const since = new Date(now().getTime() - 24 * 60 * 60 * 1000);
      const claim = await tryOns.claim(plan.key, dailyLimit ?? Number.POSITIVE_INFINITY, since);
      if (claim.kind === "quota-exceeded") return { status: "quota-exceeded" };
      if (claim.kind === "existing") return view(claim.record, plan);
      try {
        const predictionId = await startStep(plan.steps[0], baseFor(side), front);
        await tryOns.advance(claim.record.id, null, { step: 0, predictionId, storageKey: null });
        return { status: "processing", id: claim.record.id, step: 0, steps: plan.steps.length };
      } catch (error) {
        return failed(claim.record, error);
      }
    },

    // The look's finished pictures for AR (ADR 0042): the front, the back when made, and a depth map
    // for each (made once, kept beside the picture). Null until the front exists.
    async arPictures(garmentIds: readonly string[]) {
      const sides: Partial<Record<TryOnSide, { readonly url: string; readonly depthUrl?: string }>> = {};
      for (const side of ["front", "back"] as const) {
        const plan = await planFor(garmentIds, side);
        const record = plan ? await tryOns.findByKey(plan.key) : null;
        if (!record || record.status !== "ready" || !record.storageKey) continue;
        const key = record.storageKey;
        const depthKey = key.replace(/result\.webp$/, "depth.png");
        if (depthKey !== key && dependencies.depth && !(await store.stat(depthKey))) {
          try {
            const map = await dependencies.depth.estimateDepth(await toDepthInput(await store.read(key)));
            await store.write(depthKey, await processDepthMap(map), "image/png");
          } catch (error) {
            console.warn("Try-on depth map skipped:", (error as Error)?.name, (error as Error)?.message);
          }
        }
        const urls = await store.createSignedReadUrls([key, depthKey], TRY_ON_POLICY.readUrlSeconds);
        const url = urls.get(key);
        if (url) sides[side] = { url, depthUrl: depthKey !== key ? urls.get(depthKey) : undefined };
      }
      return sides.front ? { front: sides.front, back: sides.back } : null;
    },

    // Checks the running step; when it is done, keeps its picture and starts the next one.
    async advance(id: string): Promise<TryOnView | null> {
      const record = await tryOns.getById(id);
      if (!record) return null;
      const side = sideOf(record.lookKey);
      const ids = lookKeyBody(record.lookKey)
        .split("+").map((part) => LOOK_PART.exec(part)?.[1]).filter((value): value is string => Boolean(value));
      const plan = record.status === "processing" ? await planFor(ids, side) : null;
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
          const current = record.storageKey ? await store.read(record.storageKey) : baseFor(side);
          let predictionId: string;
          try {
            predictionId = await startStep(step, current, side === "back" ? await frontPicture(ids) : null);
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

        const picture = await stepPicture(output, { restoreHead: step.kind === "dress" && step.region !== "lower_body" });
        const key = `${prefix(id)}/step-${record.step}.jpg`;
        await store.write(key, picture, "image/jpeg");
        const nextStep = record.step + 1;
        // If the next step cannot start now, the picture is kept and the next poll starts it.
        const front = side === "back" ? await frontPicture(ids).catch(() => null) : null;
        const predictionId = await startStep(plan.steps[nextStep], picture, front).catch(() => null);
        const moved = await tryOns.advance(id, record.predictionId, { step: nextStep, predictionId, storageKey: key });
        if (moved && record.storageKey && record.storageKey !== key) {
          await store.remove([record.storageKey]).catch(() => undefined);
        }
        return { status: "processing", id, step: nextStep, steps: plan.steps.length };
      } catch (error) {
        return failed(record, error);
      }
    },
  };
}

export type TryOnService = ReturnType<typeof createTryOnService>;
