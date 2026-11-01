import { describe, expect, it } from "vitest";
import { createFashnPredictions, fashnApiKey, withFashn } from "@/lib/server/media/fashn-predictions";
import { PredictionUnavailableError, type ReplicatePredictions } from "@/lib/server/media/replicate-predictions";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function scripted(responses: Response[]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    const next = responses.shift();
    if (!next) throw new Error("unexpected fetch");
    return next;
  }) as typeof fetch;
  return { calls, fetchImpl };
}

describe("FASHN predictions", () => {
  it("starts a model by name and checks on it", async () => {
    const { calls, fetchImpl } = scripted([
      json(200, { id: "f1", error: null }),
      json(200, { id: "f1", status: "in_queue" }),
      json(200, { id: "f1", status: "processing" }),
      json(200, { id: "f1", status: "completed", output: ["https://cdn.fashn.ai/f1/output_0.jpg"] }),
      json(200, { id: "f2", status: "failed", error: { name: "ImageLoadError" } }),
    ]);
    const fashn = createFashnPredictions({ apiKey: "k", fetch: fetchImpl });

    expect(await fashn.start({ model: "fashn/tryon-max", input: { prompt: "p" } })).toBe("f1");
    expect(calls[0]?.url).toBe("https://api.fashn.ai/v1/run");
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ model_name: "tryon-max", inputs: { prompt: "p" } });
    expect(new Headers(calls[0]?.init?.headers).get("authorization")).toBe("Bearer k");
    expect(await fashn.check("f1")).toEqual({ status: "running" });
    expect(await fashn.check("f1")).toEqual({ status: "running" });
    expect(await fashn.check("f1")).toEqual({ status: "succeeded", output: "https://cdn.fashn.ai/f1/output_0.jpg" });
    expect(calls[3]?.url).toBe("https://api.fashn.ai/v1/status/f1");
    expect(await fashn.check("f2")).toEqual({ status: "failed" });
  });

  it("is unavailable when FASHN refuses to start, and only runs FASHN's models", async () => {
    const { fetchImpl } = scripted([json(429, { error: "ConcurrencyLimitExceeded" })]);
    const fashn = createFashnPredictions({ apiKey: "k", fetch: fetchImpl });
    await expect(fashn.start({ model: "fashn/tryon-max", input: {} })).rejects.toBeInstanceOf(PredictionUnavailableError);
    await expect(fashn.start({ version: "v", input: {} })).rejects.toBeInstanceOf(PredictionUnavailableError);
  });

  it("downloads an output with a user agent and no key", async () => {
    const { calls, fetchImpl } = scripted([new Response(new Uint8Array([1, 2, 3]))]);
    const fashn = createFashnPredictions({ apiKey: "k", fetch: fetchImpl });
    expect(await fashn.download("https://cdn.fashn.ai/f1/output_0.jpg")).toEqual(new Uint8Array([1, 2, 3]));
    const headers = new Headers(calls[0]?.init?.headers);
    expect(headers.get("user-agent")).toMatch(/electronic-wardrobe/);
    expect(headers.get("authorization")).toBeNull();
  });
});

describe("FASHN beside Replicate", () => {
  function recorder(name: string) {
    const calls: string[] = [];
    const predictions: ReplicatePredictions = {
      async start(target) {
        calls.push(`start ${target.model ?? target.version}`);
        return `${name}-1`;
      },
      async check(id) {
        calls.push(`check ${id}`);
        return { status: "running" };
      },
      async download(url) {
        calls.push(`download ${url}`);
        return new Uint8Array();
      },
    };
    return { calls, predictions };
  }

  it("sends FASHN's models to FASHN and keeps their ids apart", async () => {
    const replicate = recorder("r");
    const fashn = recorder("f");
    const both = withFashn(replicate.predictions, fashn.predictions);

    expect(await both.start({ model: "fashn/tryon-max", input: {} })).toBe("fashn:f-1");
    expect(await both.start({ model: "google/nano-banana-2-lite", input: {} })).toBe("r-1");
    await both.check("fashn:f-1");
    await both.check("r-1", "text");
    await both.download("https://replicate.delivery/xezq/out.jpg");
    await both.download("https://cdn.fashn.ai/f-1/output_0.jpg");
    // Replicate's token is never sent to a look-alike host.
    await both.download("https://replicate.delivery.example.com/out.jpg");

    expect(fashn.calls).toEqual([
      "start fashn/tryon-max", "check f-1", "download https://cdn.fashn.ai/f-1/output_0.jpg",
      "download https://replicate.delivery.example.com/out.jpg",
    ]);
    expect(replicate.calls).toEqual([
      "start google/nano-banana-2-lite", "check r-1", "download https://replicate.delivery/xezq/out.jpg",
    ]);
  });

  it("reads the key from the environment, blank as none", () => {
    expect(fashnApiKey({ FASHN_API_KEY: " k " })).toBe("k");
    expect(fashnApiKey({ FASHN_API_KEY: "  " })).toBeNull();
    expect(fashnApiKey({})).toBeNull();
  });
});
