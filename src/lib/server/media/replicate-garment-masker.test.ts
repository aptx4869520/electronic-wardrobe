import { describe, expect, it } from "vitest";
import { BackgroundRemovalUnavailableError } from "@/lib/server/media/background-remover";
import {
  createReplicateGarmentMasker,
  GARMENT_MASK_NEGATIVE_PROMPT,
} from "@/lib/server/media/replicate-garment-masker";

const MASK = new Uint8Array([255, 216, 255]);
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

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

describe("Replicate garment masker", () => {
  it("prompts by category, excludes hangers, and downloads the mask output", async () => {
    const outputs = ["https://r/annotated.jpg", "https://r/negative.jpg", "https://r/mask.jpg", "https://r/inverted.jpg"];
    const { calls, fetchImpl } = scripted([json(201, { id: "m1", status: "succeeded", output: outputs }), new Response(MASK)]);
    const masker = createReplicateGarmentMasker({ token: "t", fetch: fetchImpl, sleep: async () => {} });

    expect(await masker.maskGarment("data:image/jpeg;base64,AA", "bottoms")).toEqual(MASK);
    const input = JSON.parse(String(calls[0]?.init?.body)).input;
    expect(input.mask_prompt).toContain("skirt");
    expect(input.negative_mask_prompt).toBe(GARMENT_MASK_NEGATIVE_PROMPT);
    expect(calls[1]?.url).toBe("https://r/mask.jpg");
  });

  it("reports a missing mask or failed prediction as unavailable", async () => {
    for (const responses of [
      [json(201, { id: "m2", status: "succeeded", output: ["only-one"] })],
      [json(201, { id: "m3", status: "failed" })],
      [json(500, {})],
    ]) {
      const { fetchImpl } = scripted(responses);
      const masker = createReplicateGarmentMasker({ token: "t", fetch: fetchImpl, sleep: async () => {} });
      await expect(masker.maskGarment("https://s", "tops")).rejects.toBeInstanceOf(BackgroundRemovalUnavailableError);
    }
  });

  it("warms the model without waiting and never throws", async () => {
    const { calls, fetchImpl } = scripted([json(201, { id: "w1", status: "starting" })]);
    const masker = createReplicateGarmentMasker({ token: "t", fetch: fetchImpl });
    await masker.warmUp();
    expect(new Headers(calls[0]?.init?.headers).has("Prefer")).toBe(false);

    const failing = createReplicateGarmentMasker({ token: "t", fetch: (async () => { throw new Error("offline"); }) as typeof fetch });
    await expect(failing.warmUp()).resolves.toBeUndefined();
  });
});

