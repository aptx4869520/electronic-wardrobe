import { builtinScene } from "@/features/library-assets/scene-reference";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { ToolRequestSchema, TOOL_PREFIX, toolCost, upscaleCost, usesAgent, type ToolRequest, type ToolResult } from "./options";
import type { TryOnRecord, TryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import type { ReplicatePredictions } from "@/lib/server/media/replicate-predictions";
import type { FashnUpscaler } from "@/lib/server/media/fashn-upscaler";
import type { FashnImageAgent } from "@/lib/server/media/fashn-image-agent";
import { isKeptPhotoKey } from "@/features/try-on/photo-prefixes";

interface Manifest { readonly request: ToolRequest; readonly source: string | null; readonly charged: boolean; readonly sourcePixels: number }
export interface PhotoToolDependencies {
  readonly workspaceId: string; readonly records: TryOnRepository; readonly store: MediaObjectStore;
  readonly predictions: ReplicatePredictions; readonly upscaler: FashnUpscaler; readonly agent?: FashnImageAgent;
  readonly allowed: boolean; readonly charge: boolean; readonly now?: () => Date;
}
const SOURCE_ID = /^tryon_[0-9a-f-]{36}$/;
export function createPhotoToolService(d: PhotoToolDependencies) {
  const now = d.now ?? (() => new Date());
  const root = (id: string) => `workspaces/${d.workspaceId}/try-on/${id}/photo`;
  const owned = (key: string | null): key is string => Boolean(key?.startsWith(`workspaces/${d.workspaceId}/`));
  const ours = (r: TryOnRecord | null): r is TryOnRecord => !!r?.lookKey.startsWith(TOOL_PREFIX);
  const image = (data: Uint8Array) => sharp(data, { limitInputPixels: 25_000_000 }).rotate().flatten({ background: "#ffffff" });
  const uri = (bytes: Uint8Array) => `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;
  const result = (r: TryOnRecord): ToolResult => r.status === "ready" ? { status: "ready", id: r.id } : { status: r.status === "failed" ? "failed" : "processing", id: r.id };
  async function fail(r: TryOnRecord): Promise<ToolResult> {
    // Compare-and-set prevents a stale poll from refunding a completed result.
    const moved = await d.records.advance(r.id, r.predictionId, { step: r.step, predictionId: null, storageKey: null, status: "failed" });
    if (moved) await d.store.remove([`${root(r.id)}/tool.json`]).catch(() => undefined);
    return result((await d.records.getById(r.id)) ?? { ...r, status: "failed" });
  }
  async function finish(r: TryOnRecord, bytes: Uint8Array, cost: number, transparent = false): Promise<ToolResult> {
    if (bytes.length > 30 * 1024 * 1024) return fail(r);
    const pipeline = (transparent ? sharp(bytes, { limitInputPixels: 25_000_000 }).rotate() : image(bytes)).resize({ width: 8192, height: 8192, fit: "inside", withoutEnlargement: true });
    const output = new Uint8Array(await (transparent ? pipeline.png() : pipeline.jpeg({ quality: 94 })).toBuffer());
    if (output.length > 30 * 1024 * 1024) return fail(r);
    const key = `${root(r.id)}/result.${transparent ? "png" : "jpg"}`;
    await d.store.write(key, output, transparent ? "image/png" : "image/jpeg");
    const moved = await d.records.advance(r.id, r.predictionId, { step: 1, predictionId: null, storageKey: key, status: "ready", settledCost: cost });
    if (moved) { await d.store.remove([`${root(r.id)}/tool.json`]).catch(() => undefined); return { status: "ready", id: r.id, cost }; }
    return result((await d.records.getById(r.id)) ?? r);
  }
  return {
    async pending() { return d.records.listProcessingByPrefix ? d.records.listProcessingByPrefix(TOOL_PREFIX, 10) : []; },
    async start(sourceId: string | null, input: unknown): Promise<ToolResult> {
      const parsed = ToolRequestSchema.safeParse(input);
      if (!parsed.success || (sourceId !== null && !SOURCE_ID.test(sourceId))) return { status: "invalid-input" };
      const request = parsed.data;
      if (request.kind !== "crop" && !d.allowed) return { status: "not-allowed" };
      if (sourceId === null && request.kind !== "model-create") return { status: "no-photo" };
      if ((request.kind === "face-swap" || request.kind === "packshot") && !d.agent) return { status: "unavailable" };
      const source = sourceId ? await d.records.getById(sourceId) : null;
      const validSource = (r: TryOnRecord | null): r is TryOnRecord => !!r && r.status === "ready" && owned(r.storageKey) && (isKeptPhotoKey(r.lookKey) || /^(?:fashn1\||back5\|)/.test(r.lookKey));
      if (sourceId && !validSource(source)) return { status: "no-photo" };
      const reference = "referenceId" in request && request.referenceId ? await d.records.getById(request.referenceId) : null;
      if ("referenceId" in request && request.referenceId && !validSource(reference)) return { status: "no-photo" };
      // All source/reference reads and image validation precede the point reservation.
      let bytes: Uint8Array = new Uint8Array(); let sourcePixels = 0; let referenceImage: string | undefined;
      const prepare = async (data: Uint8Array) => {
        if (data.length > 30 * 1024 * 1024) throw new Error("Image too large");
        const prepared = await image(data).resize({ width: 4096, height: 4096, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer();
        if (prepared.length > 7 * 1024 * 1024) throw new Error("Agent image too large");
        return uri(prepared);
      };
      let sourceImage: string | undefined, backgroundImage: string | undefined;
      let backgroundWords = "Use a clean white seamless studio background.";
      try {
        if (source?.storageKey) {
          bytes = await d.store.read(source.storageKey);
          sourceImage = await prepare(bytes);
          const metadata = await image(bytes).metadata();
          sourcePixels = (metadata.width ?? 0) * (metadata.height ?? 0);
          if (!sourcePixels || (request.kind === "upscale" && sourcePixels >= 16_000_000) || (request.kind === "background-remove" && Math.min(metadata.width ?? 0, metadata.height ?? 0) < 128)) return { status: "invalid-input" };
        }
        if (reference?.storageKey) referenceImage = await prepare(await d.store.read(reference.storageKey));
        if (request.kind === "model-create" && request.backgroundId) {
          if (request.backgroundId.startsWith("studio:")) {
            const scene=await builtinScene(request.backgroundId);if(!scene)return {status:"invalid-input"};
            backgroundImage=await prepare(scene.bytes);backgroundWords=`Place the model in ${scene.words}. Use the supplied image as the empty background reference.`;
          } else {
            const scene=await d.records.getById(request.backgroundId);
            if(!validSource(scene)||!scene.lookKey.startsWith("library1|scene|")||!scene.storageKey)return {status:"no-photo"};
            backgroundImage=await prepare(await d.store.read(scene.storageKey));backgroundWords="Place the model naturally into the supplied background reference, preserving its scene, perspective and lighting. Do not copy people or clothing from the background.";
          }
        }
      } catch { return { status: "invalid-input" }; }
      const hash = createHash("sha256").update(JSON.stringify(request)).digest("hex").slice(0, 32);
      const claim = await d.records.claim(`${TOOL_PREFIX}${request.kind}|${sourceId}|${hash}`, {
        member: Number.POSITIVE_INFINITY, site: Number.POSITIVE_INFINITY,
        ...(d.charge ? { cost: toolCost(request), at: now() } : {}),
      }, new Date(now().getTime() - 86_400_000), source?.garmentIds ?? null);
      if (claim.kind === "points-short") return { status: "points-short", cost: toolCost(request), balance: claim.balance };
      if (claim.kind !== "claimed" && claim.kind !== "existing") return { status: claim.kind };
      if (claim.kind === "existing") return result(claim.record);
      const r = claim.record;
      try {
        await d.store.write(`${root(r.id)}/tool.json`, new TextEncoder().encode(JSON.stringify({ request, source: sourceId, charged: d.charge, sourcePixels } satisfies Manifest)), "application/json");
        if (request.kind === "crop") {
          const original = await image(bytes).toBuffer({ resolveWithObject: true });
          const [a, b] = request.ratio.split(":").map(Number); const ratio = a / b;
          const width = Math.min(original.info.width, Math.floor(original.info.height * ratio));
          const height = Math.min(original.info.height, Math.floor(width / ratio));
          const cropped = await sharp(original.data).extract({ width, height,
            left: Math.floor((original.info.width - width) * request.x / 100), top: Math.floor((original.info.height - height) * request.y / 100),
          }).jpeg({ quality: 94 }).toBuffer();
          return await finish(r, cropped, 0);
        }
        const quality = "resolution" in request ? { resolution: request.resolution, generation_mode: "balanced", num_images: 1, output_format: "jpeg", seed: 42 } : {};
        let id: string;
        if (request.kind === "upscale") id = await d.upscaler.start(sourceImage!);
        else if (request.kind === "face-swap" || request.kind === "packshot") id = await d.agent!.start(request.kind, request.kind === "face-swap" ? [sourceImage!, referenceImage!] : [sourceImage!]);
        else {
          const input = request.kind === "background-remove" ? { image: sourceImage! }
            : request.kind === "model-create" ? { ...quality, prompt: `${request.prompt}\n${backgroundWords}`, aspect_ratio: request.ratio, ...((backgroundImage??sourceImage) ? { image_reference: backgroundImage??sourceImage } : {}), ...(referenceImage ? { face_reference: referenceImage, face_reference_mode: "match_base" } : {}) }
            : request.kind === "model-swap" ? { ...quality, model_image: sourceImage!, prompt: request.prompt, ...(referenceImage ? { face_reference: referenceImage, face_reference_mode: "match_base" } : {}) }
            : { ...quality, image: sourceImage!, ...(request.kind === "edit" ? { prompt: request.prompt } : { aspect_ratio: request.ratio }) };
          id = await d.predictions.start({ model: `fashn/${request.kind}`, input });
        }
        await d.records.advance(r.id, null, { step: 0, predictionId: id, storageKey: null });
        return { status: "processing", id: r.id };
      } catch { return fail(r); }
    },
    async advance(id: string): Promise<ToolResult | null> {
      const r = await d.records.getById(id);
      if (!ours(r)) return null;
      if (r.status !== "processing") return result(r);
      if (now().getTime() - r.updatedAt.getTime() > 45 * 60_000) return fail(r);
      if (!r.predictionId) return result(r);
      try {
        const m = JSON.parse(Buffer.from(await d.store.read(`${root(id)}/tool.json`)).toString("utf8")) as Manifest;
        const parsed = ToolRequestSchema.safeParse(m.request); if (!parsed.success) return fail(r);
        const request = parsed.data;
        if (usesAgent(request.kind)) {
          const state = request.kind === "upscale" ? await d.upscaler.check(r.predictionId) : await d.agent!.check(r.predictionId);
          if (state.status === "failed") return fail(r);
          if (state.status !== "succeeded" || !state.output) return result(r);
          const cost = m.charged ? upscaleCost(state.credits!) : 0;
          const bytes = await d.predictions.download(state.output);
          const metadata = await image(bytes).metadata();
          if (request.kind === "upscale" && (metadata.width ?? 0) * (metadata.height ?? 0) <= m.sourcePixels) return fail(r);
          return await finish(r, bytes, cost);
        }
        const state = await d.predictions.check(r.predictionId);
        if (state.status === "failed") return fail(r);
        if (state.status === "running") return result(r);
        return await finish(r, await d.predictions.download(state.output), m.charged ? toolCost(request) : 0, request.kind === "background-remove");
      } catch { return result(r); } // A transient poll/storage failure does not launch or charge again.
    },
  };
}
