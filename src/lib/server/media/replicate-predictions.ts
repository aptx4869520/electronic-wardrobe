// Starts Replicate predictions and checks on them later, for work too long for one request (the
// try-on steps, ADR 0026). The background remover and masker wait for their result in one call instead.
const API = "https://api.replicate.com/v1";

export type PredictionState =
  | { readonly status: "running" }
  | { readonly status: "succeeded"; readonly output: string }
  | { readonly status: "failed" };

export interface PredictionTarget {
  // A pinned community model version, or an official model by name (always its latest version).
  readonly version?: string;
  readonly model?: string;
  readonly input: Readonly<Record<string, unknown>>;
}

export interface ReplicatePredictions {
  start(target: PredictionTarget): Promise<string>;
  // `outputIndex` picks one image when a model returns several (default: the first); "text" joins a
  // language model's answer, which comes in pieces.
  check(id: string, outputIndex?: number | "text"): Promise<PredictionState>;
  download(url: string): Promise<Uint8Array>;
}

export class PredictionUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PredictionUnavailableError";
  }
}

interface Prediction {
  readonly id?: string;
  readonly status?: string;
  readonly output?: unknown;
  readonly retry_after?: number;
}

export interface ReplicatePredictionsOptions {
  readonly token: string;
  readonly fetch?: typeof fetch;
  readonly sleep?: (milliseconds: number) => Promise<void>;
  // Time allowed for waiting out rate limits when starting one prediction.
  readonly startBudgetMs?: number;
}

export function createReplicatePredictions(options: ReplicatePredictionsOptions): ReplicatePredictions {
  const fetchImpl = options.fetch ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const budget = options.startBudgetMs ?? 8_000;
  const headers = { Authorization: `Bearer ${options.token}`, "Content-Type": "application/json" };

  async function readJson(response: Response): Promise<Prediction> {
    try {
      return await response.json() as Prediction;
    } catch {
      return {};
    }
  }

  return {
    async start(target) {
      const url = target.model ? `${API}/models/${target.model}/predictions` : `${API}/predictions`;
      const body = JSON.stringify(target.model ? { input: target.input } : { version: target.version, input: target.input });
      const deadline = Date.now() + budget;
      for (;;) {
        const response = await fetchImpl(url, { method: "POST", headers, body });
        const prediction = await readJson(response);
        if (response.status === 429) {
          // Replicate throttles hard while the balance is under US$5 (observed 2026-10-15).
          const retryMs = Math.max(1, prediction.retry_after ?? 2) * 1000;
          if (Date.now() + retryMs >= deadline) throw new PredictionUnavailableError("busy");
          await sleep(retryMs);
          continue;
        }
        if (!response.ok || !prediction.id) throw new PredictionUnavailableError(`start failed (${response.status})`);
        return prediction.id;
      }
    },

    async check(id, outputIndex = 0) {
      const response = await fetchImpl(`${API}/predictions/${encodeURIComponent(id)}`, { headers });
      if (!response.ok) throw new PredictionUnavailableError(`status failed (${response.status})`);
      const prediction = await readJson(response);
      if (prediction.status === "starting" || prediction.status === "processing") return { status: "running" };
      const output = !Array.isArray(prediction.output)
        ? prediction.output
        : outputIndex === "text"
          ? prediction.output.join("")
          : prediction.output[outputIndex];
      if (prediction.status === "succeeded" && typeof output === "string") return { status: "succeeded", output };
      return { status: "failed" };
    },

    async download(url) {
      const response = await fetchImpl(url, { headers: { Authorization: headers.Authorization } });
      if (!response.ok) throw new PredictionUnavailableError(`output failed (${response.status})`);
      return new Uint8Array(await response.arrayBuffer());
    },
  };
}
