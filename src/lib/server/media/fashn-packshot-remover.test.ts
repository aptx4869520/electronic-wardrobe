import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { createFashnPackshotRemover } from "@/lib/server/media/fashn-packshot-remover";
import { BackgroundRemovalUnavailableError } from "@/lib/server/media/background-remover";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
async function png(alpha = true) {
  return sharp({ create: { width: 160, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: alpha ? 0 : 1 } } }).composite([{ input: await sharp({ create: { width: 80, height: 120, channels: 4, background: "red" } }).png().toBuffer(), left: 40, top: 40 }]).png().toBuffer();
}
function script(responses: Response[]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetcher = (async (url: RequestInfo | URL, init?: RequestInit) => { calls.push({ url: String(url), init }); const next = responses.shift(); if (!next) throw new Error("unexpected request"); return next; }) as typeof fetch;
  return { fetcher, calls };
}
const completed = (output = "https://cdn.fashn.ai/image.png") => json({ status: "completed", output: [output] });
describe("FASHN packshot upload processor", () => {
  it("uses the documented packshot contract, preserves the back view and removes white before display", async () => {
    const image = await png();
    const { fetcher, calls } = script([json({ id: "p" }), json({ status: "in_queue" }), completed("https://cdn.fashn.ai/pack.png"), json({ id: "b" }), completed(), new Response(new Uint8Array(image))]);
    const remover = createFashnPackshotRemover({ apiKey: "test-only", fetch: fetcher, sleep: async () => {} });
    expect(await remover.removeBackground("data:image/jpeg;base64,fixture", { role: "back" })).toEqual(new Uint8Array(image));
    const request = JSON.parse(String(calls[0].init?.body));
    expect(request).toMatchObject({ model_name: "packshot", inputs: { product_image: "data:image/jpeg;base64,fixture", aspect_ratio: "1:1", resolution: "1k", generation_mode: "balanced", num_images: 1 } });
    expect(request.inputs.prompt).toContain("BACK"); expect(request.inputs.prompt).toContain("Preserve the actual silhouette");
    expect(JSON.parse(String(calls[3].init?.body))).toEqual({ model_name: "background-remove", inputs: { image: "https://cdn.fashn.ai/pack.png" } });
    expect(new Headers(calls[5].init?.headers).get("authorization")).toBeNull(); expect(remover.reframesSubject).toBe(true);
  });
  it("does not retry paid starts after a refused request or a failed/unknown prediction", async () => {
    for (const responses of [[json({}, 429)], [json({ id: "p" }), json({ status: "failed" })], [json({ id: "p" }), json({ status: "time_out" })], [json({ id: "p" }), json({ status: "unexpected" })]]) {
      const { fetcher, calls } = script(responses);
      await expect(createFashnPackshotRemover({ apiKey: "test", fetch: fetcher }).removeBackground("source")).rejects.toBeInstanceOf(BackgroundRemovalUnavailableError);
      expect(calls.filter(c => c.init?.method === "POST")).toHaveLength(1);
    }
  });
  it("rejects opaque outputs instead of claiming white pixels are transparent", async () => {
    const { fetcher } = script([json({ id: "p" }), completed(), json({ id: "b" }), completed(), new Response(new Uint8Array(await png(false)))]);
    await expect(createFashnPackshotRemover({ apiKey: "test", fetch: fetcher }).removeBackground("source")).rejects.toBeInstanceOf(BackgroundRemovalUnavailableError);
  });
  it("bounds polling time without starting an extra paid prediction", async () => {
    const { fetcher, calls } = script([json({ id: "p" }), json({ status: "processing" })]); let clock = 0;
    const remover = createFashnPackshotRemover({ apiKey: "test", fetch: fetcher, now: () => clock, timeoutMs: 1400, sleep: async ms => { clock += ms; } });
    await expect(remover.removeBackground("source")).rejects.toBeInstanceOf(BackgroundRemovalUnavailableError);
    expect(calls.filter(c => c.init?.method === "POST")).toHaveLength(1);
  });
});
