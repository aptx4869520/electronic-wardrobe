import { randomUUID } from "node:crypto";
import type { CurrentMemberGarmentRepository } from "@/features/garments/repositories/current-member-garment-repository";
import type { GarmentCategory } from "@/features/garments/types";
import type {
  CurrentMemberGarmentMediaRepository,
  GarmentImageRole,
} from "@/features/media/repositories/current-member-garment-media-repository";
import { MEDIA_POLICY, type GarmentImageService } from "@/features/media/services/garment-image-upload";
import sharp from "sharp";
import { onWhiteJpeg, processCutout } from "@/lib/server/media/garment-image-processing";
import {
  GARMENT_MASK_NEGATIVE_PROMPT,
  GARMENT_MASK_PROMPTS,
  REPLICATE_GROUNDED_SAM_VERSION,
} from "@/lib/server/media/replicate-garment-masker";
import { blendRepair, regionSize, touchUpRegion } from "@/lib/server/media/touch-up-region";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import { REPLICATE_BACKGROUND_MODEL_VERSION } from "@/lib/server/media/replicate-background-remover";
import type { ReplicatePredictions } from "@/lib/server/media/replicate-predictions";

// AI touch-up (ADR 0040): on request, an image model paints out the hanger, its neck and any clips
// on one side's photo and fills in the fabric they hid; the result is cut out again and offered
// next to the current image. Only the region where a hanger or clip was is taken from the model
// (touch-up-region.ts), so the rest of the piece stays exactly as photographed. Nothing changes
// until the member keeps it.

export const TOUCH_UP_MODEL = "google/nano-banana";
export const TOUCH_UP_PROCESSOR_VERSION = "touch-up-nano-banana-v2";
const PAINT_EDGE = 1024;
// Fewer pixels than this to repair means there is nothing worth a model run.
const MIN_REGION_SHARE = 0.0005;
// The model returns [annotated, negative annotated, mask, inverted mask].
const MASK_OUTPUT_INDEX = 2;
const JOB_TTL_MS = 30 * 60 * 1000;
const READ_URL_SECONDS = 30 * 60;
const HUNG: ReadonlySet<GarmentCategory> = new Set(["tops", "outerwear", "dresses", "bottoms"]);

const prompt = (role: GarmentImageRole) => [
  `This is a product photo of the ${role === "back" ? "BACK" : "front"} of one garment on a plain white background.`,
  role === "back" ? "It shows the back: keep it the back, do not turn it into the front." : "",
  "Remove every hanger, hanger hook, hanger neck or plate, clip, peg and hook from the image, including any part that sits in front of the collar or the waistband,",
  "and fill in the fabric they covered so it continues the surrounding fabric, seams, lining and folds naturally.",
  "Do not add anything that is not already there: no labels, tags, logos, text, stitching or trims.",
  "Change nothing else: keep the garment's outline, size, position, colours, buttons, pockets, texture and lighting exactly as they are.",
  "Keep the plain white background.",
].filter(Boolean).join(" ");

// What the browser carries between requests, signed by the server so it cannot be altered.
export interface TouchUpJob {
  readonly workspaceId: string;
  readonly garmentId: string;
  readonly role: GarmentImageRole;
  readonly category: GarmentCategory;
  readonly step: "mask" | "paint" | "cutout" | "ready";
  readonly predictionId?: string;
  // The garment mask's URL (hung pieces), kept until the repaint is blended in.
  readonly maskUrl?: string;
  readonly candidateKey?: string;
  readonly issuedAt: number;
}

export interface TouchUpSigner {
  sign(job: TouchUpJob): string;
  // Null when the token was altered or is not one of ours.
  verify(token: string): TouchUpJob | null;
}

export type TouchUpView =
  | { readonly status: "working"; readonly token: string; readonly step: number; readonly steps: number }
  | { readonly status: "ready"; readonly token: string; readonly beforeUrl: string; readonly afterUrl: string }
  | { readonly status: "failed" | "not-found" | "limit-reached" | "nothing-to-fix" };

export interface TouchUpDependencies {
  readonly workspaceId: string;
  readonly garments: Pick<CurrentMemberGarmentRepository, "getById">;
  readonly media: Pick<CurrentMemberGarmentMediaRepository, "listGarmentImages" | "countUploadsSince">;
  readonly store: MediaObjectStore;
  readonly predictions: ReplicatePredictions;
  readonly images: Pick<GarmentImageService, "adoptImage">;
  readonly signer: TouchUpSigner;
  readonly now?: () => number;
}

const toDataUri = (bytes: Uint8Array, mimeType: string) => `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;

export function createGarmentTouchUpService(dependencies: TouchUpDependencies) {
  const { workspaceId, garments, media, store, predictions, images, signer } = dependencies;
  const now = dependencies.now ?? (() => Date.now());

  async function currentKey(garmentId: string, role: GarmentImageRole): Promise<string | null> {
    const set = (await media.listGarmentImages([garmentId])).get(garmentId);
    return set?.[role]?.storageKey ?? null;
  }

  // A token from this member, still fresh.
  function open(token: string): TouchUpJob | null {
    const job = signer.verify(token);
    if (!job || job.workspaceId !== workspaceId || now() - job.issuedAt > JOB_TTL_MS) return null;
    return job;
  }

  const STEPS = { mask: 1, paint: 2, cutout: 3, ready: 3 } as const;
  const working = (job: TouchUpJob): TouchUpView => ({
    status: "working",
    token: signer.sign(job),
    step: STEPS[job.step],
    steps: 3,
  });

  // The current cutout as RGBA, and the region a repaint may change.
  async function regionFor(job: Pick<TouchUpJob, "garmentId" | "role" | "maskUrl">) {
    const key = await currentKey(job.garmentId, job.role);
    if (!key) return null;
    const { data, info } = await sharp(await store.read(key)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const mask = job.maskUrl
      ? new Uint8Array(await sharp(await predictions.download(job.maskUrl))
        .greyscale()
        .resize(info.width, info.height, { fit: "fill" })
        .raw()
        .toBuffer())
      : null;
    const pixels = new Uint8Array(data);
    return { pixels, width: info.width, height: info.height, region: touchUpRegion(pixels, mask, info.width, info.height) };
  }

  async function startPaint(job: Omit<TouchUpJob, "step" | "predictionId" | "issuedAt">): Promise<TouchUpView> {
    const found = await regionFor(job);
    if (!found) return { status: "not-found" };
    if (regionSize(found.region) < found.width * found.height * MIN_REGION_SHARE) return { status: "nothing-to-fix" };
    const key = await currentKey(job.garmentId, job.role);
    const photo = await onWhiteJpeg(await store.read(key ?? ""), PAINT_EDGE);
    const predictionId = await predictions.start({
      model: TOUCH_UP_MODEL,
      input: { prompt: prompt(job.role), image_input: [toDataUri(photo, "image/jpeg")], aspect_ratio: "match_input_image", output_format: "png" },
    });
    return working({ ...job, step: "paint", predictionId, issuedAt: now() });
  }

  async function ready(job: TouchUpJob): Promise<TouchUpView> {
    const before = await currentKey(job.garmentId, job.role);
    if (!before || !job.candidateKey) return { status: "not-found" };
    const urls = await store.createSignedReadUrls([before, job.candidateKey], READ_URL_SECONDS);
    const beforeUrl = urls.get(before);
    const afterUrl = urls.get(job.candidateKey);
    if (!beforeUrl || !afterUrl) return { status: "not-found" };
    return { status: "ready", token: signer.sign(job), beforeUrl, afterUrl };
  }

  return {
    async start(input: { garmentId: string; role: GarmentImageRole }): Promise<TouchUpView> {
      const garment = await garments.getById(input.garmentId);
      const key = garment ? await currentKey(input.garmentId, input.role) : null;
      if (!garment || !key) return { status: "not-found" };
      // A kept touch-up is a new image, so it counts against the daily photo limit.
      if (await media.countUploadsSince(new Date(now() - 24 * 60 * 60 * 1000)) >= MEDIA_POLICY.dailyUploadLimit) {
        return { status: "limit-reached" };
      }
      try {
        const base = { workspaceId, garmentId: input.garmentId, role: input.role, category: garment.category };
        // Hung pieces first find their hanger with the garment masker; others only have notches.
        if (!HUNG.has(garment.category)) return await startPaint(base);
        const photo = await onWhiteJpeg(await store.read(key), PAINT_EDGE);
        const predictionId = await predictions.start({
          version: REPLICATE_GROUNDED_SAM_VERSION,
          input: {
            image: toDataUri(photo, "image/jpeg"),
            mask_prompt: GARMENT_MASK_PROMPTS[garment.category],
            negative_mask_prompt: GARMENT_MASK_NEGATIVE_PROMPT,
            adjustment_factor: 0,
          },
        });
        return working({ ...base, step: "mask", predictionId, issuedAt: now() });
      } catch (error) {
        console.warn("Touch-up could not start:", (error as Error)?.name, (error as Error)?.message);
        return { status: "failed" };
      }
    },

    // Moves the job on when its current step has finished; safe to call repeatedly.
    async advance(token: string): Promise<TouchUpView> {
      const job = open(token);
      if (!job) return { status: "not-found" };
      if (job.step === "ready") return ready(job);
      try {
        const state = await predictions.check(job.predictionId ?? "", job.step === "mask" ? MASK_OUTPUT_INDEX : 0);
        if (state.status === "running") return working(job);
        if (state.status === "failed") return { status: "failed" };
        if (job.step === "mask") {
          const { workspaceId: ws, garmentId, role, category } = job;
          return await startPaint({ workspaceId: ws, garmentId, role, category, maskUrl: state.output });
        }
        const output = await predictions.download(state.output);
        if (job.step === "paint") {
          const predictionId = await predictions.start({
            version: REPLICATE_BACKGROUND_MODEL_VERSION,
            input: { image: toDataUri(output, "image/png"), format: "png" },
          });
          return working({ ...job, step: "cutout", predictionId });
        }
        // Only the repair region comes from the model; the rest stays as photographed.
        const found = await regionFor(job);
        if (!found) return { status: "not-found" };
        const repainted = new Uint8Array(await sharp(output)
          .ensureAlpha()
          .resize(found.width, found.height, { fit: "fill" })
          .raw()
          .toBuffer());
        const blended = blendRepair(found.pixels, repainted, found.region, found.width, found.height);
        const png = new Uint8Array(await sharp(blended, { raw: { width: found.width, height: found.height, channels: 4 } }).png().toBuffer());
        const image = await processCutout(png, undefined, { trimHook: HUNG.has(job.category) });
        const candidateKey = `workspaces/${workspaceId}/touch-up/${randomUUID()}.webp`;
        await store.write(candidateKey, image.bytes, image.mimeType);
        return ready({ ...job, step: "ready", predictionId: undefined, candidateKey });
      } catch (error) {
        console.warn("Touch-up step failed:", (error as Error)?.name, (error as Error)?.message);
        return { status: "failed" };
      }
    },

    // Makes the touched-up image this side's image and returns a URL to show it at once (the page's
    // own refresh follows). Null when there is nothing to keep.
    async keep(token: string): Promise<{ readonly imageUrl: string | null } | null> {
      const job = open(token);
      if (!job || job.step !== "ready" || !job.candidateKey) return null;
      const bytes = await store.read(job.candidateKey);
      const image = await processCutout(bytes, undefined, { trimHook: false });
      const { displayKey } = await images.adoptImage({
        garmentId: job.garmentId, role: job.role, image, processorVersion: TOUCH_UP_PROCESSOR_VERSION,
      });
      await store.remove([job.candidateKey]).catch(() => undefined);
      const urls = await store.createSignedReadUrls([displayKey], READ_URL_SECONDS);
      return { imageUrl: urls.get(displayKey) ?? null };
    },

    async discard(token: string): Promise<void> {
      const job = open(token);
      if (job?.candidateKey) await store.remove([job.candidateKey]).catch(() => undefined);
    },
  };
}

export type GarmentTouchUpService = ReturnType<typeof createGarmentTouchUpService>;
