import { createHash } from "node:crypto";
import { POINT_COST } from "@/features/credits/pricing";
import { isKeptPhotoKey, SCENE_PREFIX } from "@/features/try-on/photo-prefixes";
import type { TryOnRecord, TryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { normalizeTryOnPhoto, PhotoInputError } from "@/features/try-on/services/photo-try-on-service";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import type { ReplicatePredictions } from "@/lib/server/media/replicate-predictions";

// "Change the scene" (ADR 0103): a photo on the Photos page re-rendered with the lighting, setting and
// mood of a reference photograph, by Replicate google/nano-banana-pro at 2K (samples 2026-11-23: the only
// one of three that relit the person to match). The result is a new photo, "scene1|<photo id>|<reference
// hash>", kept with the others; the reference is sent to the model and never stored. Pro only, 6 points.

export const SCENE_MODEL = "google/nano-banana-pro";
export const SCENE_PROMPT = "The first image is a person's outfit photo; the second is a reference photograph. Re-render the first image so the person stands in a setting like the second image, with the second image's lighting direction, colour temperature, shadows and mood. Keep the person's face, hair, body, pose and every piece of clothing and footwear exactly as in the first image. Do not add anyone from the second image. A photorealistic full-length fashion photograph, the whole person from head to feet in frame.";

export type SceneResult =
  | { readonly status: "processing"; readonly id: string }
  | { readonly status: "ready"; readonly id: string; readonly imageUrl: string; readonly createdAt: string }
  | { readonly status: "failed"; readonly id: string }
  | { readonly status: "not-allowed" | "no-photo" | "unavailable" | "quota-exceeded" | "site-closed" }
  | { readonly status: "invalid-input"; readonly message: string }
  | { readonly status: "points-short"; readonly cost: number; readonly balance: number };

export interface SceneDependencies {
  readonly workspaceId: string;
  readonly tryOns: TryOnRepository;
  readonly store: MediaObjectStore;
  readonly predictions: ReplicatePredictions;
  // Pro, or an account without limits.
  readonly allowed: boolean;
  readonly charge: boolean;
  readonly now?: () => Date;
}

export function createSceneService(d: SceneDependencies) {
  const now = d.now ?? (() => new Date());
  const owned = (key: string | null | undefined): key is string => Boolean(key?.startsWith(`workspaces/${d.workspaceId}/`));
  const root = (id: string) => `workspaces/${d.workspaceId}/try-on/${id}/photo`;
  const isScene = (r: TryOnRecord | null): r is TryOnRecord => Boolean(r && r.lookKey.startsWith(SCENE_PREFIX));
  const uri = (bytes: Uint8Array) => `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;

  async function view(r: TryOnRecord): Promise<SceneResult> {
    if (r.status === "ready" && owned(r.storageKey)) {
      const url = (await d.store.createSignedReadUrls([r.storageKey], 3600)).get(r.storageKey);
      if (url) return { status: "ready", id: r.id, imageUrl: url, createdAt: r.updatedAt.toISOString() };
    }
    if (r.status === "processing") return { status: "processing", id: r.id };
    return { status: "failed", id: r.id };
  }

  return {
    async start(photoId: string, reference: Uint8Array): Promise<SceneResult> {
      if (!d.allowed) return { status: "not-allowed" };
      const photo = await d.tryOns.getById(photoId);
      if (!photo || photo.status !== "ready" || !owned(photo.storageKey) || !isKeptPhotoKey(photo.lookKey)) return { status: "no-photo" };
      let prepared: Uint8Array;
      try { prepared = await normalizeTryOnPhoto(reference); }
      catch (error) { return { status: "invalid-input", message: error instanceof PhotoInputError ? error.message : "The reference photo could not be prepared." }; }
      const cost = POINT_COST.scene;
      const hash = createHash("sha256").update(SCENE_PROMPT).update(prepared).digest("hex").slice(0, 32);
      const claim = await d.tryOns.claim(`${SCENE_PREFIX}${photoId}|${hash}`, {
        member: Number.POSITIVE_INFINITY, site: Number.POSITIVE_INFINITY,
        ...(d.charge ? { cost, at: now() } : {}),
      }, new Date(now().getTime() - 86_400_000), photo.garmentIds ?? null);
      if (claim.kind === "points-short") return { status: "points-short", cost, balance: claim.balance };
      if (claim.kind === "quota-exceeded" || claim.kind === "site-closed") return { status: claim.kind };
      if (claim.kind === "existing") return view(claim.record);
      try {
        const source = await d.store.read(photo.storageKey);
        const predictionId = await d.predictions.start({
          model: SCENE_MODEL,
          input: { prompt: SCENE_PROMPT, image_input: [uri(source), uri(prepared)], aspect_ratio: "match_input_image", resolution: "2K", output_format: "jpg" },
        });
        await d.tryOns.advance(claim.record.id, null, { step: 0, predictionId, storageKey: null });
        return { status: "processing", id: claim.record.id };
      } catch (error) {
        console.warn("Scene change could not start:", (error as Error)?.name, (error as Error)?.message);
        await d.tryOns.fail(claim.record.id);
        return { status: "failed", id: claim.record.id };
      }
    },

    // Checks a scene being made; when the model is done, keeps the picture as a photo.
    async advance(id: string): Promise<SceneResult | null> {
      const r = await d.tryOns.getById(id);
      if (!isScene(r)) return null;
      if (r.status !== "processing" || !r.predictionId) return view(r);
      if (now().getTime() - r.updatedAt.getTime() > 15 * 60_000) {
        await d.tryOns.fail(r.id);
        return { status: "failed", id: r.id };
      }
      try {
        const state = await d.predictions.check(r.predictionId);
        if (state.status === "running") return view(r);
        if (state.status === "failed") {
          await d.tryOns.fail(r.id);
          return { status: "failed", id: r.id };
        }
        const bytes = await normalizeTryOnPhoto(await d.predictions.download(state.output), 30 * 1024 * 1024, 2560);
        const key = `${root(r.id)}/result.jpg`;
        await d.store.write(key, bytes, "image/jpeg");
        await d.tryOns.advance(r.id, r.predictionId, { step: 1, predictionId: null, storageKey: key, status: "ready" });
        return view({ ...r, status: "ready", storageKey: key, updatedAt: now() });
      } catch (error) {
        console.warn("Scene change will be checked again:", (error as Error)?.name, (error as Error)?.message);
        return view(r);
      }
    },
  };
}

export type SceneService = ReturnType<typeof createSceneService>;
