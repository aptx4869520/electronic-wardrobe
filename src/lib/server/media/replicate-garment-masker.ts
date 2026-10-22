import type { GarmentCategory } from "@/features/garments/types";
import { BackgroundRemovalUnavailableError } from "@/lib/server/media/background-remover";
import type { GarmentMasker } from "@/lib/server/media/garment-masker";

// schananas/grounded_sam (MIT wrapper of Grounding DINO + Segment Anything): text-prompted masks
// with a negative prompt. Pinned; checked 2026-10-15 on two hanging-garment photos.
export const REPLICATE_GROUNDED_SAM_VERSION =
  "ee871c19efb1941f55f66a3d7d960428c8a5afcb77449547fe8e5a3ab9ebc21c";
const API = "https://api.replicate.com/v1";
// A 16 × 16 grey PNG: the cheapest input that still boots the model. The prediction itself
// fails (nothing to segment, about 0.4 s billed); only the boot matters.
const WARM_UP_IMAGE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAHElEQVQokWPoIBEwjGogAjAQowgZjGogBtA+lADnoJgQ2ess4gAAAABJRU5ErkJggg==";
// The model returns [annotated, negative annotated, mask, inverted mask].
const MASK_OUTPUT_INDEX = 2;

export const GARMENT_MASK_PROMPTS: Record<GarmentCategory, string> = {
  outerwear: "coat, jacket, garment",
  tops: "shirt, top, sweater, garment",
  bottoms: "skirt, trousers, pants, shorts, garment",
  dresses: "dress, garment",
  footwear: "shoes, boots, sneakers",
  bags: "bag, handbag, backpack",
  accessories: "hat, scarf, belt, glasses, necklace, gloves, accessory",
};
export const GARMENT_MASK_NEGATIVE_PROMPT = "hanger, clip, hook, wire";

interface Prediction {
  readonly id?: string;
  readonly status?: string;
  readonly output?: unknown;
  readonly retry_after?: number;
}

export interface ReplicateMaskerOptions {
  readonly token: string;
  readonly fetch?: typeof fetch;
  readonly sleep?: (milliseconds: number) => Promise<void>;
  readonly timeoutMs?: number;
}

export function createReplicateGarmentMasker(options: ReplicateMaskerOptions): GarmentMasker {
  const fetchImpl = options.fetch ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  // Shorter than the remover's budget: this model boots cold after idle periods (30–80 s
  // observed 2026-10-15), and a skipped mask only means the hanger stays.
  const timeoutMs = options.timeoutMs ?? 25_000;
  const headers = { Authorization: `Bearer ${options.token}`, "Content-Type": "application/json" };
  const unavailable = (message: string) => new BackgroundRemovalUnavailableError(`Garment mask: ${message}`);

  async function readJson(response: Response): Promise<Prediction> {
    try {
      return await response.json() as Prediction;
    } catch {
      return {};
    }
  }

  return {
    version: "replicate-groundedsam-ee871c19",

    async warmUp() {
      try {
        await fetchImpl(`${API}/predictions`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            version: REPLICATE_GROUNDED_SAM_VERSION,
            input: { image: WARM_UP_IMAGE, mask_prompt: "garment", negative_mask_prompt: "hanger", adjustment_factor: 0 },
          }),
        });
      } catch {
        // Warming is an optimisation only.
      }
    },

    async maskGarment(source, category) {
      const deadline = Date.now() + timeoutMs;
      let prediction: Prediction | null = null;
      while (!prediction) {
        const waitSeconds = Math.max(1, Math.min(55, Math.floor((deadline - Date.now()) / 1000)));
        const response = await fetchImpl(`${API}/predictions`, {
          method: "POST",
          headers: { ...headers, Prefer: `wait=${waitSeconds}` },
          body: JSON.stringify({
            version: REPLICATE_GROUNDED_SAM_VERSION,
            input: {
              image: source,
              mask_prompt: GARMENT_MASK_PROMPTS[category],
              negative_mask_prompt: GARMENT_MASK_NEGATIVE_PROMPT,
              adjustment_factor: 0,
            },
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

      const outputs = Array.isArray(prediction.output) ? prediction.output : [];
      const maskUrl = outputs[MASK_OUTPUT_INDEX];
      if (prediction.status !== "succeeded" || typeof maskUrl !== "string") throw unavailable("did not succeed");
      const mask = await fetchImpl(maskUrl, { headers: { Authorization: headers.Authorization } });
      if (!mask.ok) throw unavailable(`output failed (${mask.status})`);
      return new Uint8Array(await mask.arrayBuffer());
    },
  };
}
