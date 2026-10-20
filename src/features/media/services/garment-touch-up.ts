import { randomUUID } from "node:crypto";
import type { CurrentMemberGarmentRepository } from "@/features/garments/repositories/current-member-garment-repository";
import type { GarmentCategory } from "@/features/garments/types";
import type {
  CurrentMemberGarmentMediaRepository,
  GarmentImageRole,
} from "@/features/media/repositories/current-member-garment-media-repository";
import { MEDIA_POLICY, type GarmentImageService } from "@/features/media/services/garment-image-upload";
import { onWhiteJpeg, processCutout } from "@/lib/server/media/garment-image-processing";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import { REPLICATE_BACKGROUND_MODEL_VERSION } from "@/lib/server/media/replicate-background-remover";
import type { ReplicatePredictions } from "@/lib/server/media/replicate-predictions";

// AI touch-up (ADR 0040): on request, an image model paints out the hanger, its neck and any clips
// on one side's photo and fills in the fabric they hid; the result is cut out again and offered
// next to the current image. Nothing changes until the member keeps it.

export const TOUCH_UP_MODEL = "google/nano-banana";
export const TOUCH_UP_PROCESSOR_VERSION = "touch-up-nano-banana-v1";
const JOB_TTL_MS = 30 * 60 * 1000;
const READ_URL_SECONDS = 30 * 60;
const HUNG: ReadonlySet<GarmentCategory> = new Set(["tops", "outerwear", "dresses", "bottoms"]);

const PROMPT = [
  "This is a product photo of one garment on a plain white background.",
  "Remove every hanger, hanger hook, hanger neck or plate, clip, peg and hook from the image, including any part that sits in front of the collar or the waistband,",
  "and fill in the fabric they covered so it continues the surrounding fabric, seams, lining and folds naturally.",
  "Change nothing else: keep the garment's outline, size, position, colours, buttons, pockets, labels, texture and lighting exactly as they are.",
  "Keep the plain white background.",
].join(" ");

// What the browser carries between requests, signed by the server so it cannot be altered.
export interface TouchUpJob {
  readonly workspaceId: string;
  readonly garmentId: string;
  readonly role: GarmentImageRole;
  readonly category: GarmentCategory;
  readonly step: "paint" | "cutout" | "ready";
  readonly predictionId?: string;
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
  | { readonly status: "failed" | "not-found" | "limit-reached" };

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

  const working = (job: TouchUpJob): TouchUpView => ({
    status: "working",
    token: signer.sign(job),
    step: job.step === "paint" ? 1 : 2,
    steps: 2,
  });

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
        const photo = await onWhiteJpeg(await store.read(key));
        const predictionId = await predictions.start({
          model: TOUCH_UP_MODEL,
          input: { prompt: PROMPT, image_input: [toDataUri(photo, "image/jpeg")], aspect_ratio: "match_input_image", output_format: "png" },
        });
        return working({
          workspaceId, garmentId: input.garmentId, role: input.role, category: garment.category,
          step: "paint", predictionId, issuedAt: now(),
        });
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
        const state = await predictions.check(job.predictionId ?? "");
        if (state.status === "running") return working(job);
        if (state.status === "failed") return { status: "failed" };
        const output = await predictions.download(state.output);
        if (job.step === "paint") {
          const predictionId = await predictions.start({
            version: REPLICATE_BACKGROUND_MODEL_VERSION,
            input: { image: toDataUri(output, "image/png"), format: "png" },
          });
          return working({ ...job, step: "cutout", predictionId });
        }
        const image = await processCutout(output, undefined, { trimHook: HUNG.has(job.category) });
        const candidateKey = `workspaces/${workspaceId}/touch-up/${randomUUID()}.webp`;
        await store.write(candidateKey, image.bytes, image.mimeType);
        return ready({ ...job, step: "ready", predictionId: undefined, candidateKey });
      } catch (error) {
        console.warn("Touch-up step failed:", (error as Error)?.name, (error as Error)?.message);
        return { status: "failed" };
      }
    },

    // Makes the touched-up image this side's image. Returns false when there is nothing to keep.
    async keep(token: string): Promise<boolean> {
      const job = open(token);
      if (!job || job.step !== "ready" || !job.candidateKey) return false;
      const bytes = await store.read(job.candidateKey);
      const image = await processCutout(bytes, undefined, { trimHook: false });
      await images.adoptImage({ garmentId: job.garmentId, role: job.role, image, processorVersion: TOUCH_UP_PROCESSOR_VERSION });
      await store.remove([job.candidateKey]).catch(() => undefined);
      return true;
    },

    async discard(token: string): Promise<void> {
      const job = open(token);
      if (job?.candidateKey) await store.remove([job.candidateKey]).catch(() => undefined);
    },
  };
}

export type GarmentTouchUpService = ReturnType<typeof createGarmentTouchUpService>;
