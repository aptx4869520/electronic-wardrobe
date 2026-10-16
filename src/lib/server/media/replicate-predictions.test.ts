import { describe, expect, it } from "vitest";
import { createReplicatePredictions, PredictionUnavailableError } from "@/lib/server/media/replicate-predictions";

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

describe("Replicate predictions", () => {
  it("starts a pinned version or an official model, waiting out rate limits", async () => {
    const { calls, fetchImpl } = scripted([
      json(429, { retry_after: 1 }),
      json(201, { id: "p1", status: "starting" }),
      json(201, { id: "p2", status: "starting" }),
    ]);
    const waits: number[] = [];
    const predictions = createReplicatePredictions({ token: "t", fetch: fetchImpl, sleep: async (ms) => { waits.push(ms); } });

    expect(await predictions.start({ version: "v1", input: { a: 1 } })).toBe("p1");
    expect(waits).toEqual([1000]);
    expect(JSON.parse(String(calls[1]?.init?.body))).toEqual({ version: "v1", input: { a: 1 } });
    expect(await predictions.start({ model: "google/nano-banana", input: { b: 2 } })).toBe("p2");
    expect(calls[2]?.url).toBe("https://api.replicate.com/v1/models/google/nano-banana/predictions");
    expect(JSON.parse(String(calls[2]?.init?.body))).toEqual({ input: { b: 2 } });
  });

  it("reports running, succeeded with the first output, or failed", async () => {
    const { fetchImpl } = scripted([
      json(200, { status: "processing" }),
      json(200, { status: "succeeded", output: ["https://out/1.jpg"] }),
      json(200, { status: "succeeded", output: "https://out/2.png" }),
      json(200, { status: "canceled" }),
    ]);
    const predictions = createReplicatePredictions({ token: "t", fetch: fetchImpl });
    expect(await predictions.check("a")).toEqual({ status: "running" });
    expect(await predictions.check("b")).toEqual({ status: "succeeded", output: "https://out/1.jpg" });
    expect(await predictions.check("c")).toEqual({ status: "succeeded", output: "https://out/2.png" });
    expect(await predictions.check("d")).toEqual({ status: "failed" });
  });

  it("gives up starting when throttled past its budget", async () => {
    const { fetchImpl } = scripted([json(429, { retry_after: 30 })]);
    const predictions = createReplicatePredictions({ token: "t", fetch: fetchImpl, startBudgetMs: 5_000 });
    await expect(predictions.start({ version: "v", input: {} })).rejects.toBeInstanceOf(PredictionUnavailableError);
  });
});
