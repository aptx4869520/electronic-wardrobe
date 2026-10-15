import {
  BackgroundRemovalUnavailableError,
  type BackgroundRemover,
} from "@/lib/server/media/background-remover";

// 851-labs/background-remover (MIT, wraps transparent-background), pinned so results do not
// change underneath us. Checked 2026-10-15; see ADR 0011.
export const REPLICATE_BACKGROUND_MODEL_VERSION =
  "a029dff38972b5fda4ec5d75d7d1cd25aeff621d2cf4946a41055d7db66b80bc";
const API = "https://api.replicate.com/v1";

interface Prediction {
  readonly id?: string;
  readonly status?: "starting" | "processing" | "succeeded" | "failed" | "canceled";
  readonly output?: unknown;
  readonly error?: unknown;
  readonly retry_after?: number;
}

export interface ReplicateRemoverOptions {
  readonly token: string;
  readonly fetch?: typeof fetch;
  readonly sleep?: (milliseconds: number) => Promise<void>;
  // Total time budget for one removal, including throttling waits.
  readonly timeoutMs?: number;
}

export function createReplicateBackgroundRemover(options: ReplicateRemoverOptions): BackgroundRemover {
  const fetchImpl = options.fetch ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const timeoutMs = options.timeoutMs ?? 45_000;
  const headers = {
    Authorization: `Bearer ${options.token}`,
    "Content-Type": "application/json",
  };

  async function readJson(response: Response): Promise<Prediction> {
    try {
      return await response.json() as Prediction;
    } catch {
      return {};
    }
  }

  return {
    version: "replicate-851labs-a029dff3",

    async removeBackground(sourceUrl) {
      const deadline = Date.now() + timeoutMs;
      let prediction: Prediction | null = null;

      // Create the prediction, waiting out rate limits within the time budget. Replicate
      // throttles hard while the account balance is below US$5 (observed 2026-10-15).
      while (!prediction) {
        const waitSeconds = Math.max(1, Math.min(55, Math.floor((deadline - Date.now()) / 1000)));
        const response = await fetchImpl(`${API}/predictions`, {
          method: "POST",
          headers: { ...headers, Prefer: `wait=${waitSeconds}` },
          body: JSON.stringify({
            version: REPLICATE_BACKGROUND_MODEL_VERSION,
            input: { image: sourceUrl, format: "png" },
          }),
        });
        const body = await readJson(response);
        if (response.status === 429) {
          const retryMs = Math.max(1, body.retry_after ?? 2) * 1000;
          if (Date.now() + retryMs >= deadline) {
            throw new BackgroundRemovalUnavailableError("Background removal is busy");
          }
          await sleep(retryMs);
          continue;
        }
        if (!response.ok) {
          throw new BackgroundRemovalUnavailableError(`Background removal request failed (${response.status})`);
        }
        prediction = body;
      }

      // `Prefer: wait` usually returns the finished prediction; otherwise poll until the deadline.
      while (prediction.status === "starting" || prediction.status === "processing") {
        if (!prediction.id || Date.now() >= deadline) {
          throw new BackgroundRemovalUnavailableError("Background removal timed out");
        }
        await sleep(1000);
        const response = await fetchImpl(`${API}/predictions/${prediction.id}`, { headers });
        if (!response.ok) {
          throw new BackgroundRemovalUnavailableError(`Background removal status failed (${response.status})`);
        }
        prediction = await readJson(response);
      }

      if (prediction.status !== "succeeded" || typeof prediction.output !== "string") {
        throw new BackgroundRemovalUnavailableError("Background removal did not succeed");
      }
      const output = await fetchImpl(prediction.output, { headers: { Authorization: headers.Authorization } });
      if (!output.ok) {
        throw new BackgroundRemovalUnavailableError(`Background removal output failed (${output.status})`);
      }
      return new Uint8Array(await output.arrayBuffer());
    },
  };
}
