import type { MemberTier } from "@/features/credits/pricing";
import type { TryOnRecord, TryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import type { ReplicatePredictions } from "@/lib/server/media/replicate-predictions";

// Look videos (ADR 0103): a short clip of a finished photo try-on, by FASHN image-to-video. Kept in
// try_on_looks under "video1|<photo id>|<size>", so the claim, its points, the refund when FASHN fails
// and the polling are the try-ons' own; the MP4 goes to the private look-videos bucket. Only photo
// try-ons: a faceless mannequin barely moves (samples, 2026-11-23).

export const VIDEO_PREFIX = "video1|";
import { isKeptPhotoKey } from "@/features/try-on/photo-prefixes";

export const VIDEO_SIZES = {
  "5s-720p": { duration: 5, resolution: "720p", points: 5, tiers: ["plus", "pro"] },
  // Pro only, at a higher margin (owner, 2026-11-23: 9 → 12, 18 → 24).
  "5s-1080p": { duration: 5, resolution: "1080p", points: 12, tiers: ["pro"] },
  "10s-1080p": { duration: 10, resolution: "1080p", points: 24, tiers: ["pro"] },
} as const satisfies Record<string, { duration: 5 | 10; resolution: string; points: number; tiers: readonly MemberTier[] }>;
export type VideoSize = keyof typeof VIDEO_SIZES;
export const isVideoSize = (value: unknown): value is VideoSize => typeof value === "string" && value in VIDEO_SIZES;

export type LookVideo =
  | { readonly status: "processing"; readonly id: string; readonly size: VideoSize }
  | { readonly status: "ready"; readonly id: string; readonly size: VideoSize; readonly videoUrl: string }
  | { readonly status: "failed"; readonly id: string; readonly size: VideoSize };

export interface SavedVideo { readonly id: string; readonly videoUrl: string; readonly createdAt: string; readonly size: VideoSize }

export type StartVideoResult =
  | LookVideo
  | { readonly status: "not-allowed" | "no-photo" | "site-closed" | "quota-exceeded" | "unavailable" }
  | { readonly status: "points-short"; readonly cost: number; readonly balance: number };

export interface LookVideoDependencies {
  readonly workspaceId: string;
  readonly tryOns: TryOnRepository;
  // Where the photo try-ons are (garment-images) and where the videos go (look-videos).
  readonly photos: MediaObjectStore;
  readonly videos: MediaObjectStore;
  readonly predictions: ReplicatePredictions;
  // The sizes this member may make; an account without limits may make all.
  readonly allowed: readonly VideoSize[];
  // Points are charged unless the account is one the owner lets use things freely.
  readonly charge: boolean;
  readonly now?: () => Date;
}

const keyOf = (photoId: string, size: VideoSize) => `${VIDEO_PREFIX}${photoId}|${size}`;
const sizeOf = (lookKey: string): VideoSize => {
  const size = lookKey.split("|")[2];
  return isVideoSize(size) ? size : "5s-720p";
};
export const photoIdOfVideo = (lookKey: string) => lookKey.split("|")[1] ?? "";

export function createLookVideoService(d: LookVideoDependencies) {
  const now = d.now ?? (() => new Date());
  const owned = (key: string | null | undefined): key is string => Boolean(key?.startsWith(`workspaces/${d.workspaceId}/`));
  const isVideo = (r: TryOnRecord | null): r is TryOnRecord => Boolean(r && r.lookKey.startsWith(VIDEO_PREFIX));

  async function view(r: TryOnRecord): Promise<LookVideo> {
    const size = sizeOf(r.lookKey);
    if (r.status === "ready" && owned(r.storageKey)) {
      const url = (await d.videos.createSignedReadUrls([r.storageKey], 3600)).get(r.storageKey);
      if (url) return { status: "ready", id: r.id, size, videoUrl: url };
    }
    if (r.status === "processing") return { status: "processing", id: r.id, size };
    return { status: "failed", id: r.id, size };
  }

  return {
    // The videos of one photo try-on, newest first, with any still being made moved on.
    async forPhoto(photoId: string): Promise<readonly LookVideo[]> {
      const records = (await Promise.all((Object.keys(VIDEO_SIZES) as VideoSize[]).map((size) => d.tryOns.findByKey(keyOf(photoId, size)))))
        .filter(isVideo).filter((r) => r.status !== "failed");
      return Promise.all(records.map((r) => (r.status === "processing" ? this.advance(r.id) : view(r))))
        .then((videos) => videos.filter((video): video is LookVideo => video !== null));
    },

    async library(): Promise<readonly SavedVideo[]> {
      const rows = (await d.tryOns.listReadyByPrefix(["video1|"], 120)).filter(r => owned(r.storageKey));
      const urls = await d.videos.createSignedReadUrls(rows.map(r => r.storageKey!), 3600);
      return rows.flatMap(r => { const videoUrl = urls.get(r.storageKey!); const size = r.lookKey.split("|")[2];
        return videoUrl && isVideoSize(size) ? [{ id: r.id, videoUrl, size, createdAt: r.updatedAt.toISOString() }] : [];
      });
    },
    async remove(id: string): Promise<boolean> {
      const r = await d.tryOns.getById(id); if (!r || !isVideo(r) || r.status !== "ready" || !owned(r.storageKey)) return false;
      const key = await d.tryOns.retire(r.lookKey); if (key && owned(key)) await d.videos.remove([key]);
      return true;
    },
    async start(photoId: string, size: VideoSize): Promise<StartVideoResult> {
      if (!d.allowed.includes(size)) return { status: "not-allowed" };
      const photo = await d.tryOns.getById(photoId);
      if (!photo || photo.status !== "ready" || !owned(photo.storageKey) || !isKeptPhotoKey(photo.lookKey)) {
        return { status: "no-photo" };
      }
      const cost = VIDEO_SIZES[size].points;
      const claim = await d.tryOns.claim(keyOf(photoId, size), {
        member: Number.POSITIVE_INFINITY, site: Number.POSITIVE_INFINITY,
        ...(d.charge ? { cost, at: now() } : {}),
      }, new Date(now().getTime() - 86_400_000));
      if (claim.kind === "points-short") return { status: "points-short", cost, balance: claim.balance };
      if (claim.kind === "quota-exceeded" || claim.kind === "site-closed") return { status: claim.kind };
      if (claim.kind === "existing") return view(claim.record);
      try {
        const image = await d.photos.read(photo.storageKey);
        const predictionId = await d.predictions.start({
          model: "fashn/image-to-video",
          input: { image: `data:image/jpeg;base64,${Buffer.from(image).toString("base64")}`, duration: VIDEO_SIZES[size].duration, resolution: VIDEO_SIZES[size].resolution },
        });
        await d.tryOns.advance(claim.record.id, null, { step: 0, predictionId, storageKey: null });
        return { status: "processing", id: claim.record.id, size };
      } catch (error) {
        console.warn("Look video could not start:", (error as Error)?.name, (error as Error)?.message);
        await d.tryOns.fail(claim.record.id);
        return { status: "failed", id: claim.record.id, size };
      }
    },

    // Checks a video being made; when FASHN is done, keeps the MP4. Null for anything not a video.
    async advance(id: string): Promise<LookVideo | null> {
      const r = await d.tryOns.getById(id);
      if (!isVideo(r)) return null;
      if (r.status !== "processing" || !r.predictionId) return view(r);
      if (now().getTime() - r.updatedAt.getTime() > 20 * 60_000) {
        await d.tryOns.fail(r.id);
        return { status: "failed", id: r.id, size: sizeOf(r.lookKey) };
      }
      try {
        const state = await d.predictions.check(r.predictionId);
        if (state.status === "running") return view(r);
        if (state.status === "failed") {
          await d.tryOns.fail(r.id);
          return { status: "failed", id: r.id, size: sizeOf(r.lookKey) };
        }
        const bytes = await d.predictions.download(state.output);
        const key = `workspaces/${d.workspaceId}/videos/${r.id}.mp4`;
        await d.videos.write(key, bytes, "video/mp4");
        await d.tryOns.advance(r.id, r.predictionId, { step: 1, predictionId: null, storageKey: key, status: "ready" });
        return view({ ...r, status: "ready", storageKey: key });
      } catch (error) {
        // Network trouble: tried again on the next poll.
        console.warn("Look video will be checked again:", (error as Error)?.name, (error as Error)?.message);
        return view(r);
      }
    },
  };
}

export type LookVideoService = ReturnType<typeof createLookVideoService>;
