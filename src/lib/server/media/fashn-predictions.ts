import {
  PredictionUnavailableError,
  type PredictionState,
  type PredictionTarget,
  type ReplicatePredictions,
} from "@/lib/server/media/replicate-predictions";

// FASHN's API (ADR 0057) in the same start / check / download shape as Replicate's predictions, so a
// try-on step does not care which service runs it. A target's `model` is "fashn/<model_name>".
const API = "https://api.fashn.ai/v1";
export const FASHN_MODEL_PREFIX = "fashn/";
// FASHN's ids are kept with this prefix, so a look in progress is checked with the service that runs it.
const ID_PREFIX = "fashn:";
// FASHN's output store refuses some default user agents (Python's was refused, 2026-11-01).
const USER_AGENT = "electronic-wardrobe/1.0";

interface FashnStatus {
  readonly id?: string;
  readonly status?: string;
  readonly output?: unknown;
}

export interface FashnPredictionsOptions {
  readonly apiKey: string;
  readonly fetch?: typeof fetch;
}

export function createFashnPredictions(options: FashnPredictionsOptions): ReplicatePredictions {
  const fetchImpl = options.fetch ?? fetch;
  const headers = { Authorization: `Bearer ${options.apiKey}`, "Content-Type": "application/json", "User-Agent": USER_AGENT };

  async function readJson(response: Response): Promise<FashnStatus> {
    try {
      return await response.json() as FashnStatus;
    } catch {
      return {};
    }
  }

  return {
    async start(target) {
      const modelName = target.model?.startsWith(FASHN_MODEL_PREFIX) ? target.model.slice(FASHN_MODEL_PREFIX.length) : null;
      if (!modelName) throw new PredictionUnavailableError("not a FASHN model");
      const response = await fetchImpl(`${API}/run`, {
        method: "POST",
        headers,
        body: JSON.stringify({ model_name: modelName, inputs: target.input }),
      });
      const started = await readJson(response);
      // A busy account (429) or any other refusal is tried again by the next poll.
      if (!response.ok || !started.id) throw new PredictionUnavailableError(`start failed (${response.status})`);
      return started.id;
    },

    async check(id, outputIndex = 0): Promise<PredictionState> {
      const response = await fetchImpl(`${API}/status/${encodeURIComponent(id)}`, { headers });
      if (!response.ok) throw new PredictionUnavailableError(`status failed (${response.status})`);
      const state = await readJson(response);
      if (state.status === "failed" || state.status === "canceled") return { status: "failed" };
      if (state.status !== "completed") return { status: "running" };
      const output = Array.isArray(state.output) && typeof outputIndex === "number" ? state.output[outputIndex] : null;
      return typeof output === "string" ? { status: "succeeded", output } : { status: "failed" };
    },

    async download(url) {
      const response = await fetchImpl(url, { headers: { "User-Agent": USER_AGENT } });
      if (!response.ok) throw new PredictionUnavailableError(`output failed (${response.status})`);
      return new Uint8Array(await response.arrayBuffer());
    },
  };
}

const isReplicateUrl = (url: string) => {
  try {
    const host = new URL(url).hostname;
    return ["replicate.delivery", "replicate.com"].some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
};

// Replicate's predictions, with FASHN's models sent to FASHN. Outputs from anywhere but Replicate are
// fetched without Replicate's token, which is never sent to another service.
export function withFashn(replicate: ReplicatePredictions, fashn: ReplicatePredictions): ReplicatePredictions {
  return {
    async start(target: PredictionTarget) {
      return target.model?.startsWith(FASHN_MODEL_PREFIX) ? `${ID_PREFIX}${await fashn.start(target)}` : replicate.start(target);
    },
    check(id, outputIndex) {
      return id.startsWith(ID_PREFIX) ? fashn.check(id.slice(ID_PREFIX.length), outputIndex) : replicate.check(id, outputIndex);
    },
    download(url) {
      return isReplicateUrl(url) ? replicate.download(url) : fashn.download(url);
    },
  };
}

// Whether the classic try-on dresses tops and bottoms with FASHN (ADR 0057): only with a key.
export const fashnApiKey = (environment: Readonly<Record<string, string | undefined>> = process.env) =>
  environment.FASHN_API_KEY?.trim() || null;
