import { randomUUID } from "node:crypto";
import type { PointsAccount } from "@/features/credits/credit-ledger";
import { POINT_COST } from "@/features/credits/pricing";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import {
  GARMENT_IMAGE_ROLES,
  type CurrentMemberGarmentMediaRepository,
  type GarmentImageRole,
} from "@/features/media/repositories/current-member-garment-media-repository";
import type { GarmentImageUrls } from "@/features/wardrobe/member-wardrobe";
import type { CurrentMemberGarmentRepository } from "@/features/garments/repositories/current-member-garment-repository";
import type { GarmentCategory } from "@/features/garments/types";
import type { BackgroundRemover, PieceDetails } from "@/lib/server/media/background-remover";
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
import { cleanShapeNote } from "@/features/media/shape-note";
import { SILHOUETTE_MIN_AGREEMENT, silhouetteAgreement } from "@/lib/server/media/silhouette";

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
  // The member's points do not cover the photo (ADR 0082).
  | "points-short"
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
  // A remover that only cuts the photo out (ADR 0074). Beside a generative packshot remover it makes
  // the faithful version too: kept as the image when the packshot changed the piece's outline,
  // otherwise kept beside it so the member can switch.
  readonly photoRemover?: BackgroundRemover | null;
  // Keep the uploaded original privately beside a plain cutout too (ADR 0099), so the member can have
  // it redrawn as a packshot later (a paid touch-up). A generative remover's original is always kept.
  readonly keepOriginal?: boolean;
  // Removes hangers and clips (ADR 0011 addendum). Null skips that step.
  readonly masker?: GarmentMasker | null;
  // Depth map for the 3D relief (ADR 0025). Null or absent skips that step.
  readonly depth?: DepthEstimator | null;
  // Reads the garment's category, which tells the masker what to look for.
  readonly garments?: Pick<CurrentMemberGarmentRepository, "getById">;
  readonly now?: () => Date;
  // The member's points (ADR 0082): when given, an uploaded photo the remover redraws or cuts out
  // costs POINT_COST.upload, given back when that fails or the plain photo is kept.
  readonly points?: PointsAccount | null;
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

// The two versions of a photo (ADR 0074): the generated packshot, and the photo's own cutout. The
// one not in use is kept beside the image, named after its kind.
export type PhotoVersion = "packshot" | "photo";
export const PHOTO_VERSIONS: readonly PhotoVersion[] = ["packshot", "photo"];
export function alternateKeyOf(displayKey: string, version: PhotoVersion): string | null {
  return displayKey.endsWith("/display.webp") ? displayKey.replace(/display\.webp$/, `alternate-${version}.webp`) : null;
}

function withSidecarKeys(keys: readonly string[]): string[] {
  return keys.flatMap((key) => [
    key, depthKeyOf(key), originalSourceKeyOf(key), openingKeyOf(key), roughOpeningKeyOf(key),
    ...PHOTO_VERSIONS.map((version) => alternateKeyOf(key, version)),
  ].filter((value): value is string => Boolean(value)));
}

interface MadeImage {
  readonly image: ProcessedImage;
  readonly processorVersion: string;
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
  const photoRemover = dependencies.photoRemover ?? null;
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

  // A cutout made by one remover, cleaned and framed. Hook trimming and the garment mask need the
  // cutout to sit where the photo had it, which a reframed packshot does not.
  async function cutOut(
    remover: BackgroundRemover, input: string, category: GarmentCategory | null, role: GarmentImageRole, note: string | null = null,
    piece: PieceDetails | null = null,
  ): Promise<MadeImage> {
    const [cutout, mask] = await Promise.all([
      remover.removeBackground(input, { role, note, piece }),
      remover.reframesSubject ? undefined : garmentMask(input, category),
    ]);
    // Hung pieces may still show a hook when the mask model was too slow to answer.
    const image = await processCutout(cutout, mask, { trimHook: !remover.reframesSubject && category !== null && HUNG_CATEGORIES.has(category) });
    return { image, processorVersion: image.maskApplied && masker ? `${remover.version}+${masker.version}` : remover.version };
  }

  async function produceDisplayImage(
    sourceKey: string,
    source: Uint8Array,
    category: GarmentCategory | null,
    role: GarmentImageRole,
    note: string | null,
    // The piece's colour and material, named in a packshot's instructions.
    piece: PieceDetails | null = null,
  ): Promise<MadeImage & { readonly alternate?: MadeImage & { readonly version: PhotoVersion } }> {
    if (remover) {
      try {
        const removalInput = await removalSource(sourceKey, source);
        if (removalInput) {
          // A packshot is redrawn, so the photo's own cutout is made beside it to check its outline.
          if (remover.reframesSubject && photoRemover) {
            const [packshot, photo] = await Promise.allSettled([
              cutOut(remover, removalInput, category, role, note, piece),
              cutOut(photoRemover, removalInput, category, role),
            ]);
            if (packshot.status === "fulfilled" && photo.status === "fulfilled") {
              const agreement = await silhouetteAgreement(packshot.value.image.bytes, photo.value.image.bytes);
              const kept = agreement >= SILHOUETTE_MIN_AGREEMENT;
              // The score is logged so the threshold can be tuned from real uploads; no image data.
              console.info("Packshot outline check:", { role, category, agreement: Number(agreement.toFixed(3)), kept: kept ? "packshot" : "photo" });
              return kept
                ? { ...packshot.value, alternate: { ...photo.value, version: "photo" } }
                : { ...photo.value, alternate: { ...packshot.value, version: "packshot" } };
            }
            if (packshot.status === "fulfilled") return packshot.value;
            if (photo.status === "fulfilled") return photo.value;
            throw packshot.reason;
          }
          return await cutOut(remover, removalInput, category, role, note, piece);
        }
      } catch (error) {
        // Logged so fallbacks are visible in server logs; no keys or image data are included.
        console.warn("Background removal fell back to the photo:", (error as Error)?.name, (error as Error)?.message);
        // Throttled, out of credit, timed out, or nothing recognized: keep the photo instead.
      }
    }
    return { image: await processPhoto(source), processorVersion: MEDIA_POLICY.photoProcessorVersion };
  }

  // Makes an image processed on the server (an AI touch-up, ADR 0040, or a sample piece, ADR
  // 0044) the garment's image for this side, through the same records as an upload, depth map
  // included. A depth map given with the image is stored as it is instead of being estimated.
  async function adoptImage(input: {
    garmentId: string;
    role: GarmentImageRole;
    image: ProcessedImage;
    processorVersion: string;
    depthMap?: Uint8Array;
    // Files to keep beside the new image, by where they go relative to its display key.
    sidecars?: readonly { readonly keyOf: (displayKey: string) => string | null; readonly bytes: Uint8Array; readonly mimeType: string }[];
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
    for (const sidecar of input.sidecars ?? []) {
      const key = sidecar.keyOf(displayKey);
      if (key) await store.write(key, sidecar.bytes, sidecar.mimeType);
    }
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
  }

  async function switchableVersion(displayKey: string): Promise<
    { readonly version: PhotoVersion; readonly from: "alternate" | "original"; readonly key: string } | null
  > {
    for (const version of PHOTO_VERSIONS) {
      const key = alternateKeyOf(displayKey, version);
      if (key && await store.stat(key)) return { version, from: "alternate", key };
    }
    // Only a generated packshot keeps its original, so the image in use is the packshot.
    const original = originalSourceKeyOf(displayKey);
    if (photoRemover && original && await store.stat(original)) return { version: "photo", from: "original", key: original };
    return null;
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
    // `note` is the member's optional shape note for a packshot (ADR 0075).
    async finalize(input: { assetId: string; note?: string | null }) {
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

      const points = remover ? dependencies.points ?? null : null;
      const pointsFor = `upload:${input.assetId}`;
      if (points) {
        const spent = await points.spend(POINT_COST.upload, pointsFor);
        if (!spent.ok) {
          throw new GarmentImageUploadError(
            "points-short",
            `A photo takes ${POINT_COST.upload} points and you have ${spent.balance}. Get more on the Plans page.`,
          );
        }
      }
      const refund = () => points?.refund(pointsFor).catch((error: unknown) => {
        console.warn("Upload points could not be given back:", (error as Error)?.message);
      });

      const garment = dependencies.garments ? await dependencies.garments.getById(target.garmentId) : null;
      let produced: Awaited<ReturnType<typeof produceDisplayImage>>;
      try {
        produced = await produceDisplayImage(
          pending.storageKey, source, garment?.category ?? null, target.role, cleanShapeNote(input.note),
          garment ? { color: garment.color, material: garment.material } : null,
        );
      } catch (error) {
        await refund();
        throw error;
      }
      const { image, processorVersion, alternate } = produced;
      // Nothing was made from it: the plain photo is kept, at no cost.
      if (processorVersion === MEDIA_POLICY.photoProcessorVersion) await refund();
      const displayKey = `${assetPrefix(context.workspaceId, target.garmentId, target.role, input.assetId)}/display.webp`;
      await store.write(displayKey, image.bytes, image.mimeType);
      const alternateKey = alternate ? alternateKeyOf(displayKey, alternate.version) : null;
      if (alternate && alternateKey) await store.write(alternateKey, alternate.image.bytes, alternate.image.mimeType);
      // A generative packshot can change details: preserve the original privately beside its asset.
      const generated = remover?.reframesSubject && (processorVersion === remover.version || alternate !== undefined);
      const keep = generated || (dependencies.keepOriginal === true && processorVersion !== MEDIA_POLICY.photoProcessorVersion);
      const originalKey = keep ? originalSourceKeyOf(displayKey) : null;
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
        // The packshot changed the piece's outline, so the photo's own cutout is in use (ADR 0074).
        packshotSetAside: alternate?.version === "packshot",
      };
    },

    adoptImage,

    // Which sides can be redrawn as a packshot from their private original (ADR 0075).
    async packshotRedo(garmentId: string): Promise<Partial<Record<GarmentImageRole, boolean>>> {
      if (!remover?.reframesSubject) return {};
      const set = (await media.listGarmentImages([garmentId])).get(garmentId);
      const result: Partial<Record<GarmentImageRole, boolean>> = {};
      for (const role of GARMENT_IMAGE_ROLES) {
        const key = set?.[role]?.storageKey;
        const original = key ? originalSourceKeyOf(key) : null;
        if (original && await store.stat(original)) result[role] = true;
      }
      return result;
    },

    // Which version each side could switch to (ADR 0074): the one kept beside it, or the photo's own
    // cutout, made on request from the private original of a packshot uploaded before both were kept.
    async photoVersions(garmentId: string): Promise<Partial<Record<GarmentImageRole, PhotoVersion>>> {
      const set = (await media.listGarmentImages([garmentId])).get(garmentId);
      const result: Partial<Record<GarmentImageRole, PhotoVersion>> = {};
      for (const role of GARMENT_IMAGE_ROLES) {
        const key = set?.[role]?.storageKey;
        const other = key ? await switchableVersion(key) : null;
        if (other) result[role] = other.version;
      }
      return result;
    },

    // Makes the other version this side's image; the one in use is kept beside it, so switching back
    // costs nothing. Null when there is nothing to switch to.
    async switchPhotoVersion(input: { garmentId: string; role: GarmentImageRole }): Promise<{ readonly imageUrl: string | null; readonly version: PhotoVersion } | null> {
      const set = (await media.listGarmentImages([input.garmentId])).get(input.garmentId);
      const currentKey = set?.[input.role]?.storageKey;
      const other = currentKey ? await switchableVersion(currentKey) : null;
      if (!currentKey || !other) return null;
      let made: MadeImage;
      if (other.from === "alternate") {
        made = {
          image: await processCutout(await store.read(other.key), undefined, { trimHook: false }),
          processorVersion: (other.version === "packshot" ? remover?.version : photoRemover?.version) ?? `alternate-${other.version}`,
        };
      } else {
        if (!photoRemover) return null;
        const since = new Date(now().getTime() - 24 * 60 * 60 * 1000);
        if (await media.countUploadsSince(since) >= MEDIA_POLICY.dailyUploadLimit) {
          throw new GarmentImageUploadError("quota-exceeded", "You have reached today's photo limit. Try again tomorrow.");
        }
        const original = await store.read(other.key);
        const removalInput = await removalSource(other.key, original);
        if (!removalInput) return null;
        const garment = dependencies.garments ? await dependencies.garments.getById(input.garmentId) : null;
        made = await cutOut(photoRemover, removalInput, garment?.category ?? null, input.role);
      }
      const current = other.version === "packshot" ? "photo" : "packshot";
      const originalKey = originalSourceKeyOf(currentKey);
      const originalInfo = originalKey ? await store.stat(originalKey) : null;
      const original = originalKey && originalInfo ? await store.read(originalKey) : null;
      const originalType = originalInfo?.contentType;
      const { displayKey } = await adoptImage({
        garmentId: input.garmentId,
        role: input.role,
        image: made.image,
        processorVersion: made.processorVersion,
        sidecars: [
          { keyOf: (key) => alternateKeyOf(key, current), bytes: await store.read(currentKey), mimeType: "image/webp" },
          ...(original ? [{ keyOf: originalSourceKeyOf, bytes: original, mimeType: originalType ?? "image/jpeg" }] : []),
        ],
      });
      const urls = await store.createSignedReadUrls([displayKey], MEDIA_POLICY.readUrlSeconds);
      return { imageUrl: urls.get(displayKey) ?? null, version: other.version };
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
