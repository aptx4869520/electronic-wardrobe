import { describe, expect, it } from "vitest";
import { BackgroundRemovalUnavailableError } from "@/lib/server/media/background-remover";
import { createReplicateDepthEstimator } from "@/lib/server/media/replicate-depth-estimator";

const PNG = new Uint8Array([137, 80, 78, 71]);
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

describe("Replicate depth estimator", () => {
  it("asks for the Apache-licensed Small model and returns the grey depth map", async () => {
    const { calls, fetchImpl } = scripted([
      json(201, { id: "d1", status: "succeeded", output: { grey_depth: "https://replicate.delivery/g.png", color_depth: "x" } }),
      new Response(PNG),
    ]);
    const estimator = createReplicateDepthEstimator({ token: "t", fetch: fetchImpl, sleep: async () => {} });

    expect(await estimator.estimateDepth("data:image/jpeg;base64,AA")).toEqual(PNG);
    expect(JSON.parse(String(calls[0]?.init?.body)).input).toEqual({ image: "data:image/jpeg;base64,AA", model_size: "Small" });
    expect(calls[1]?.url).toBe("https://replicate.delivery/g.png");
  });

  it("reports failures as unavailable so the upload carries on without depth", async () => {
    for (const responses of [
      [json(402, {})],
      [json(201, { id: "d2", status: "failed" })],
      [json(201, { id: "d3", status: "succeeded", output: {} })],
    ]) {
      const { fetchImpl } = scripted(responses);
      const estimator = createReplicateDepthEstimator({ token: "t", fetch: fetchImpl, sleep: async () => {} });
      await expect(estimator.estimateDepth("x")).rejects.toBeInstanceOf(BackgroundRemovalUnavailableError);
    }
  });
});
