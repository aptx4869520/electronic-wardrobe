import { BackgroundRemovalUnavailableError } from "@/lib/server/media/background-remover";
import type { DepthEstimator } from "@/lib/server/media/depth-estimator";

// chenxwh/depth-anything-v2 with the Small model (Depth Anything V2 Small is Apache-2.0; Base and
// Large are CC BY-NC 4.0, so they are never requested). Pinned; checked 2026-10-16 on the demo
// cutouts: about 0.7 s of compute per image.
export const REPLICATE_DEPTH_MODEL_VERSION =
  "b239ea33cff32bb7abb5db39ffe9a09c14cbc2894331d1ef66fe096eed88ebd4";
const API = "https://api.replicate.com/v1";

interface Prediction {
  readonly id?: string;
  readonly status?: string;
  readonly output?: { readonly grey_depth?: unknown } | null;
  readonly retry_after?: number;
}

export interface ReplicateDepthOptions {
  readonly token: string;
  readonly fetch?: typeof fetch;
  readonly sleep?: (milliseconds: number) => Promise<void>;
  readonly timeoutMs?: number;
}

export function createReplicateDepthEstimator(options: ReplicateDepthOptions): DepthEstimator {
  const fetchImpl = options.fetch ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  // Short: the upload has already waited for the cutout, and a missing depth map only means a
  // smoother relief.
  const timeoutMs = options.timeoutMs ?? 15_000;
  const headers = { Authorization: `Bearer ${options.token}`, "Content-Type": "application/json" };
  const unavailable = (message: string) => new BackgroundRemovalUnavailableError(`Depth: ${message}`);

  async function readJson(response: Response): Promise<Prediction> {
    try {
      return await response.json() as Prediction;
    } catch {
      return {};
    }
  }

  return {
    version: "replicate-depthanything2s-b239ea33",

    async estimateDepth(source) {
      const deadline = Date.now() + timeoutMs;
      let prediction: Prediction | null = null;
      while (!prediction) {
        const waitSeconds = Math.max(1, Math.min(55, Math.floor((deadline - Date.now()) / 1000)));
        const response = await fetchImpl(`${API}/predictions`, {
          method: "POST",
          headers: { ...headers, Prefer: `wait=${waitSeconds}` },
          body: JSON.stringify({
            version: REPLICATE_DEPTH_MODEL_VERSION,
            input: { image: source, model_size: "Small" },
          }),
        });
        const body = await readJson(response);
        if (response.status === 429) {
          const retryMs = Math.max(1, body.retry_after ?? 2) * 1000;
          if (Date.now() + retryMs >= deadline) throw unavailable("busy");
          await sleep(retryMs);
          continue;
        }
        if (!response.ok) throw unavailable(`request failed (${response.status})`);
        prediction = body;
      }

      while (prediction.status === "starting" || prediction.status === "processing") {
        if (!prediction.id || Date.now() >= deadline) throw unavailable("timed out");
        await sleep(1000);
        const response = await fetchImpl(`${API}/predictions/${prediction.id}`, { headers });
        if (!response.ok) throw unavailable(`status failed (${response.status})`);
        prediction = await readJson(response);
      }

      const output = prediction.output?.grey_depth;
      if (prediction.status !== "succeeded" || typeof output !== "string") throw unavailable("did not succeed");
      const image = await fetchImpl(output, { headers: { Authorization: headers.Authorization } });
      if (!image.ok) throw unavailable(`output failed (${image.status})`);
      return new Uint8Array(await image.arrayBuffer());
    },
  };
}
