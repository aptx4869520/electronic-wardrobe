import { randomUUID } from "node:crypto";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import {
  GARMENT_IMAGE_ROLES,
  type CurrentMemberGarmentMediaRepository,
  type GarmentImageRole,
} from "@/features/media/repositories/current-member-garment-media-repository";
import type { GarmentImageUrls } from "@/features/wardrobe/member-wardrobe";
import type { CurrentMemberGarmentRepository } from "@/features/garments/repositories/current-member-garment-repository";
import type { GarmentCategory } from "@/features/garments/types";
import type { BackgroundRemover } from "@/lib/server/media/background-remover";
import type { DepthEstimator } from "@/lib/server/media/depth-estimator";
import { openingKeyOf, roughOpeningKeyOf } from "@/lib/server/media/front-opening";
import type { GarmentMasker } from "@/lib/server/media/garment-masker";
import {
  inspectSourceImage,
  processCutout,
  processDepthMap,
  processPhoto,
  toDepthInput,
  toRemovalDataUri,
  type ProcessedImage,
} from "@/lib/server/media/garment-image-processing";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";

// One place for the upload limits (docs/MEDIA_ARCHITECTURE.md "Image preprocessing policy").
export const MEDIA_POLICY = {
  sourceMimeTypes: ["image/jpeg", "image/png", "image/webp"] as const,
  maxSourceBytes: 10 * 1024 * 1024,
  // Photo-processing attempts per member per rolling day (ADR 0011 cost guard).
  dailyUploadLimit: 60,
  readUrlSeconds: 60 * 60,
  removalSourceUrlSeconds: 10 * 60,
  photoProcessorVersion: "photo-v1",
} as const;

export type GarmentImageUploadErrorCode =
  | "invalid-request"
  | "quota-exceeded"
  | "upload-missing"
  | "invalid-image"
  | "not-found";

export class GarmentImageUploadError extends Error {
  constructor(readonly code: GarmentImageUploadErrorCode, message: string) {
    super(message);
    this.name = "GarmentImageUploadError";
  }
}

export interface GarmentImageServiceDependencies {
  readonly context: AuthorizedPersonalWorkspaceContext;
  readonly media: CurrentMemberGarmentMediaRepository;
  readonly store: MediaObjectStore;
  // Null when no provider is configured; uploads then keep the photo.
  readonly remover: BackgroundRemover | null;
  // Removes hangers and clips (ADR 0011 addendum). Null skips that step.
  readonly masker?: GarmentMasker | null;
  // Depth map for the 3D relief (ADR 0025). Null or absent skips that step.
  readonly depth?: DepthEstimator | null;
  // Reads the garment's category, which tells the masker what to look for.
  readonly garments?: Pick<CurrentMemberGarmentRepository, "getById">;
  readonly now?: () => Date;
}

// Pieces photographed on a hanger; shoes and bags have no hook, and a bag's handle must stay.
const HUNG_CATEGORIES: ReadonlySet<GarmentCategory> = new Set(["tops", "outerwear", "dresses", "bottoms"]);

const ASSET_ID = /^asset_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EXTENSIONS: Record<(typeof MEDIA_POLICY.sourceMimeTypes)[number], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

// Object keys are built only here. The garment and role are part of the key, so finalize can
// recover them from the server's own record instead of trusting the browser.
function assetPrefix(workspaceId: string, garmentId: string, role: GarmentImageRole, assetId: string) {
  return `workspaces/${workspaceId}/garments/${garmentId}/${role}/${assetId}`;
}

// A cutout's depth map is stored beside its display image and goes wherever that image goes; it
// has no row of its own (ADR 0025).
export function depthKeyOf(displayKey: string): string | null {
  return displayKey.endsWith("/display.webp") ? displayKey.replace(/display\.webp$/, "depth.png") : null;
}

function withDepthKeys(keys: readonly string[]): string[] {
  return keys.flatMap((key) => [key, depthKeyOf(key)].filter((value): value is string => Boolean(value)));
}

// An image's key with everything kept beside it (also where its front is open, found when it is first
// tried on, ADR 0053 addendum), to remove together.
export function originalSourceKeyOf(displayKey: string): string | null {
  return displayKey.endsWith("/display.webp") ? displayKey.replace(/display\.webp$/, "original-source") : null;
}

function withSidecarKeys(keys: readonly string[]): string[] {
  return keys.flatMap((key) => [key, depthKeyOf(key), originalSourceKeyOf(key), openingKeyOf(key), roughOpeningKeyOf(key)].filter((value): value is string => Boolean(value)));
}

function isPrivateHost(url: string): boolean {
  const { hostname } = new URL(url);
  return hostname === "localhost"
    || hostname.endsWith(".localhost")
    || hostname === "127.0.0.1"
    || hostname === "[::1]"
    || hostname.startsWith("192.168.")
    || hostname.startsWith("10.");
}

function parseSourceKey(workspaceId: string, key: string) {
  const match = /^workspaces\/([^/]+)\/garments\/([^/]+)\/(front|back)\/(asset_[^/]+)\/source\.(jpg|png|webp)$/.exec(key);
  if (!match || match[1] !== workspaceId) return null;
  return { garmentId: match[2], role: match[3] as GarmentImageRole, assetId: match[4] };
}

export function createGarmentImageService(dependencies: GarmentImageServiceDependencies) {
  const { context, media, store, remover } = dependencies;
  const masker = dependencies.masker ?? null;
  const depth = dependencies.depth ?? null;
  const now = dependencies.now ?? (() => new Date());

  // The provider fetches a short-lived signed URL, so the photo is never stored on its side.
  // Local Storage (development) is unreachable from the internet; send the bytes instead.
  async function removalSource(sourceKey: string, source: Uint8Array): Promise<string | null> {
    const urls = await store.createSignedReadUrls([sourceKey], MEDIA_POLICY.removalSourceUrlSeconds);
    const sourceUrl = urls.get(sourceKey);
    if (!sourceUrl) return null;
    return isPrivateHost(sourceUrl) ? toRemovalDataUri(source) : sourceUrl;
  }

  async function garmentMask(input: string, category: GarmentCategory | null): Promise<Uint8Array | undefined> {
    if (!masker || !category) return undefined;
    try {
      return await masker.maskGarment(input, category);
    } catch (error) {
      console.warn("Hanger removal skipped:", (error as Error)?.name, (error as Error)?.message);
      return undefined;
    }
  }

  // Best effort: the garment still shows in 3D without it, only smoother.
  async function storeDepthMap(displayKey: string, display: Uint8Array) {
    const key = depthKeyOf(displayKey);
    if (!depth || !key) return;
    try {
      const map = await processDepthMap(await depth.estimateDepth(await toDepthInput(display)));
      await store.write(key, map, "image/png");
    } catch (error) {
      console.warn("Depth map skipped:", (error as Error)?.name, (error as Error)?.message);
    }
  }

  async function produceDisplayImage(
    sourceKey: string,
    source: Uint8Array,
    category: GarmentCategory | null,
    role: GarmentImageRole,
  ): Promise<{ image: ProcessedImage; processorVersion: string }> {
    if (remover) {
      try {
        const removalInput = await removalSource(sourceKey, source);
        if (removalInput) {
          // Legacy masks share the source; reframed packshots must not use that source mask.
          const [cutout, mask] = await Promise.all([
            remover.removeBackground(removalInput, { role }),
            remover.reframesSubject ? undefined : garmentMask(removalInput, category),
          ]);
          // Hung pieces may still show a hook when the mask model was too slow to answer.
          const image = await processCutout(cutout, mask, { trimHook: !remover.reframesSubject && category !== null && HUNG_CATEGORIES.has(category) });
          const processorVersion = image.maskApplied && masker ? `${remover.version}+${masker.version}` : remover.version;
          return { image, processorVersion };
        }
      } catch (error) {
        // Logged so fallbacks are visible in server logs; no keys or image data are included.
        console.warn("Background removal fell back to the photo:", (error as Error)?.name, (error as Error)?.message);
        // Throttled, out of credit, timed out, or nothing recognized: keep the photo instead.
      }
    }
    return { image: await processPhoto(source), processorVersion: MEDIA_POLICY.photoProcessorVersion };
  }

  return {
    // Step 1 of an upload: checks the request and quota, records a pending asset, and returns a
    // single-use URL the browser PUTs the (already resized) photo to.
    async begin(input: { garmentId: string; role: string; mimeType: string; byteSize: number }) {
      if (
        !GARMENT_IMAGE_ROLES.includes(input.role as GarmentImageRole)
        || !(MEDIA_POLICY.sourceMimeTypes as readonly string[]).includes(input.mimeType)
        || !Number.isInteger(input.byteSize)
        || input.byteSize < 1
        || input.byteSize > MEDIA_POLICY.maxSourceBytes
        || !/^garment_[0-9a-f-]{36}$/.test(input.garmentId)
      ) {
        throw new GarmentImageUploadError("invalid-request", "Choose a JPEG, PNG, or WebP photo under 10 MB.");
      }
      const since = new Date(now().getTime() - 24 * 60 * 60 * 1000);
      if (await media.countUploadsSince(since) >= MEDIA_POLICY.dailyUploadLimit) {
        throw new GarmentImageUploadError("quota-exceeded", "You have reached today's photo limit. Try again tomorrow.");
      }

      const role = input.role as GarmentImageRole;
      const assetId = `asset_${randomUUID()}`;
      const extension = EXTENSIONS[input.mimeType as keyof typeof EXTENSIONS];
      const sourceKey = `${assetPrefix(context.workspaceId, input.garmentId, role, assetId)}/source.${extension}`;
      try {
        await media.beginUpload({
          assetId,
          garmentId: input.garmentId,
          storageProvider: store.provider,
          sourceKey,
          mimeType: input.mimeType,
          byteSize: input.byteSize,
        });
      } catch (error) {
        if (error instanceof Error && error.name === "RepositoryEntityNotFoundError") {
          throw new GarmentImageUploadError("not-found", "This garment is no longer available.");
        }
        throw error;
      }
      const { url } = await store.createSignedUpload(sourceKey);
      return { assetId, uploadUrl: url };
    },

    // Step 2, after the browser upload: verifies the stored bytes, removes the background (or
    // keeps the photo), stores the display image, and makes it the garment's image.
    async finalize(input: { assetId: string }) {
      if (!ASSET_ID.test(input.assetId)) {
        throw new GarmentImageUploadError("invalid-request", "This upload could not be found.");
      }
      const pending = await media.getPending(input.assetId);
      const target = pending && parseSourceKey(context.workspaceId, pending.storageKey);
      if (!pending || !target || target.assetId !== input.assetId) {
        throw new GarmentImageUploadError("not-found", "This upload could not be found.");
      }

      const stored = await store.stat(pending.storageKey);
      if (!stored) {
        throw new GarmentImageUploadError("upload-missing", "The photo did not finish uploading. Try again.");
      }
      if (stored.byteSize > MEDIA_POLICY.maxSourceBytes || stored.contentType !== pending.mimeType) {
        await media.markFailed(input.assetId);
        await store.remove([pending.storageKey]);
        throw new GarmentImageUploadError("invalid-image", "This file is not a supported photo.");
      }

      const source = await store.read(pending.storageKey);
      try {
        await inspectSourceImage(source);
      } catch {
        await media.markFailed(input.assetId);
        await store.remove([pending.storageKey]);
        throw new GarmentImageUploadError("invalid-image", "This file is not a supported photo.");
      }

      const garment = dependencies.garments ? await dependencies.garments.getById(target.garmentId) : null;
      const { image, processorVersion } = await produceDisplayImage(pending.storageKey, source, garment?.category ?? null, target.role);
      const displayKey = `${assetPrefix(context.workspaceId, target.garmentId, target.role, input.assetId)}/display.webp`;
      await store.write(displayKey, image.bytes, image.mimeType);
      // A generative packshot can change details: preserve the original privately beside its asset.
      const originalKey = remover?.reframesSubject ? originalSourceKeyOf(displayKey) : null;
      if (originalKey) await store.write(originalKey, source, pending.mimeType);
      // Only a cutout has an outline to build a relief from.
      if (processorVersion !== MEDIA_POLICY.photoProcessorVersion) await storeDepthMap(displayKey, image.bytes);
      const { replaced } = await media.completeUpload({
        assetId: input.assetId,
        garmentId: target.garmentId,
        role: target.role,
        storageKey: displayKey,
        mimeType: image.mimeType,
        byteSize: image.bytes.byteLength,
        checksum: image.checksum,
        width: image.width,
        height: image.height,
        processorVersion,
      });

      // Best-effort cleanup: remove the transient upload (generative originals have a sidecar). A replaced image is
      // removed now or later from the `deleting` queue.
      await store.remove([pending.storageKey]).catch(() => undefined);
      if (replaced) {
        try {
          await store.remove(withSidecarKeys([replaced.storageKey]));
          await media.forgetDeleted(replaced.assetId);
        } catch {
          // Left in `deleting` for a later cleanup pass.
        }
      }

      return {
        garmentId: target.garmentId,
        role: target.role,
        backgroundRemoved: processorVersion !== MEDIA_POLICY.photoProcessorVersion,
      };
    },

    // Makes an image processed on the server (an AI touch-up, ADR 0040, or a sample piece, ADR
    // 0044) the garment's image for this side, through the same records as an upload, depth map
    // included. A depth map given with the image is stored as it is instead of being estimated.
    async adoptImage(input: {
      garmentId: string;
      role: GarmentImageRole;
      image: ProcessedImage;
      processorVersion: string;
      depthMap?: Uint8Array;
    }) {
      const assetId = `asset_${randomUUID()}`;
      const displayKey = `${assetPrefix(context.workspaceId, input.garmentId, input.role, assetId)}/display.webp`;
      await media.beginUpload({
        assetId,
        garmentId: input.garmentId,
        storageProvider: store.provider,
        sourceKey: displayKey,
        mimeType: input.image.mimeType,
        byteSize: input.image.bytes.byteLength,
      });
      await store.write(displayKey, input.image.bytes, input.image.mimeType);
      const depthKey = depthKeyOf(displayKey);
      if (input.depthMap && depthKey) await store.write(depthKey, input.depthMap, "image/png");
      else await storeDepthMap(displayKey, input.image.bytes);
      const { replaced } = await media.completeUpload({
        assetId,
        garmentId: input.garmentId,
        role: input.role,
        storageKey: displayKey,
        mimeType: input.image.mimeType,
        byteSize: input.image.bytes.byteLength,
        checksum: input.image.checksum,
        width: input.image.width,
        height: input.image.height,
        processorVersion: input.processorVersion,
      });
      if (replaced) {
        try {
          await store.remove(withSidecarKeys([replaced.storageKey]));
          await media.forgetDeleted(replaced.assetId);
        } catch {
          // Left in `deleting` for a later cleanup pass.
        }
      }
      return { displayKey };
    },

    // Signed read URLs for the ready images of these garments (one batch per page).
    async readImageUrls(garmentIds: readonly string[]): Promise<ReadonlyMap<string, GarmentImageUrls>> {
      const images = await media.listGarmentImages(garmentIds);
      const keys = [...images.values()].flatMap((set) => [set.front?.storageKey, set.back?.storageKey])
        .filter((key): key is string => Boolean(key));
      // Depth maps are signed too; one that was never made simply gets no URL.
      const urls = await store.createSignedReadUrls(withDepthKeys(keys), MEDIA_POLICY.readUrlSeconds);
      const depthOf = (key: string | undefined) => {
        const depthKey = key && depthKeyOf(key);
        return (depthKey && urls.get(depthKey)) || undefined;
      };
      const result = new Map<string, GarmentImageUrls>();
      for (const [garmentId, set] of images) {
        const front = set.front && urls.get(set.front.storageKey);
        const back = set.back && urls.get(set.back.storageKey);
        if (front) {
          result.set(garmentId, {
            front,
            back: back || undefined,
            frontDepth: depthOf(set.front?.storageKey),
            backDepth: back ? depthOf(set.back?.storageKey) : undefined,
          });
        } else if (back) {
          result.set(garmentId, { front: back, frontDepth: depthOf(set.back?.storageKey) });
        }
      }
      return result;
    },

    // Removes objects of replaced or deleted images; safe to repeat.
    async cleanUp(limit = 20) {
      const queued = await media.listDeleting(limit);
      for (const item of queued) {
        await store.remove(withSidecarKeys([item.storageKey]));
        await media.forgetDeleted(item.assetId);
      }
      return queued.length;
    },
  };
}

export type GarmentImageService = ReturnType<typeof createGarmentImageService>;
