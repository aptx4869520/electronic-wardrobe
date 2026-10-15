import { describe, expect, it } from "vitest";
import { BackgroundRemovalUnavailableError } from "@/lib/server/media/background-remover";
import { createReplicateBackgroundRemover } from "@/lib/server/media/replicate-background-remover";

const PNG = new Uint8Array([137, 80, 78, 71]);
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// A scripted fetch: each call takes the next response; records the URLs requested.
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

const noSleep = async () => {};

describe("Replicate background remover", () => {
  it("returns the output image of a prediction that finished while waiting", async () => {
    const { calls, fetchImpl } = scripted([
      json(201, { id: "p1", status: "succeeded", output: "https://replicate.delivery/out.png" }),
      new Response(PNG),
    ]);
    const remover = createReplicateBackgroundRemover({ token: "t", fetch: fetchImpl, sleep: noSleep });

    expect(await remover.removeBackground("https://storage/signed.jpg")).toEqual(PNG);
    const body = JSON.parse(String(calls[0]?.init?.body));
    expect(body.input).toEqual({ image: "https://storage/signed.jpg", format: "png" });
    expect(new Headers(calls[0]?.init?.headers).get("Prefer")).toMatch(/^wait=\d+$/);
  });

  it("waits out rate limiting and polls an unfinished prediction", async () => {
    const { calls, fetchImpl } = scripted([
      json(429, { retry_after: 2 }),
      json(201, { id: "p2", status: "processing" }),
      json(200, { id: "p2", status: "succeeded", output: "https://replicate.delivery/out.png" }),
      new Response(PNG),
    ]);
    const waits: number[] = [];
    const remover = createReplicateBackgroundRemover({
      token: "t",
      fetch: fetchImpl,
      sleep: async (ms) => { waits.push(ms); },
    });

    expect(await remover.removeBackground("https://s")).toEqual(PNG);
    expect(waits).toEqual([2000, 1000]);
    expect(calls[2]?.url).toBe("https://api.replicate.com/v1/predictions/p2");
  });

  it("reports failures as unavailable so the caller can fall back to the photo", async () => {
    const cases: Response[][] = [
      [json(402, { detail: "insufficient credit" })],
      [json(201, { id: "p3", status: "failed", error: "boom" })],
      [json(201, { id: "p4", status: "succeeded", output: "https://x/out.png" }), new Response("", { status: 404 })],
    ];
    for (const responses of cases) {
      const { fetchImpl } = scripted(responses);
      const remover = createReplicateBackgroundRemover({ token: "t", fetch: fetchImpl, sleep: noSleep });
      await expect(remover.removeBackground("https://s")).rejects.toBeInstanceOf(BackgroundRemovalUnavailableError);
    }
  });

  it("gives up on throttling once the time budget is spent", async () => {
    const { fetchImpl } = scripted([json(429, { retry_after: 30 })]);
    const remover = createReplicateBackgroundRemover({ token: "t", fetch: fetchImpl, sleep: noSleep, timeoutMs: 5_000 });
    await expect(remover.removeBackground("https://s")).rejects.toBeInstanceOf(BackgroundRemovalUnavailableError);
  });
});
