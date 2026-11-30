// Agent Images is used only for one upscale. No user prompt reaches this request.
export interface UpscaleState { readonly status: "running" | "failed" | "succeeded"; readonly output?: string; readonly credits?: number }
export function createFashnUpscaler(apiKey: string, request: typeof fetch = fetch) {
  const headers = { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
  const api = "https://api.fashn.ai/v1";
  return {
    async start(image: string): Promise<string> {
      const response = await request(`${api}/agent/images/run`, { method: "POST", headers, signal: AbortSignal.timeout(30_000), body: JSON.stringify({
        images: [image], generation_mode: "fast", resolution: "4k",
        prompt: "Use image-upscale exactly once on the first image, enlarging to 4k. Return that upscale only. Do not generate, edit, remove backgrounds, or make variations. Preserve the original image and aspect ratio.",
      }) });
      const body = await response.json() as { id?: unknown };
      if (!response.ok || typeof body.id !== "string") throw new Error("Upscale unavailable");
      return body.id;
    },
    async check(id: string): Promise<UpscaleState> {
      const response = await request(`${api}/agent/status/${encodeURIComponent(id)}`, { headers, signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new Error("Upscale status unavailable");
      const body = await response.json() as { status?: string; credits_used?: number; predictions?: { tool?: string; status?: string; results?: string[] }[] };
      if (["failed", "canceled"].includes(body.status ?? "")) return { status: "failed" };
      if (body.status !== "completed") return { status: "running" };
      // A generated image is not passed off as an upscale if the Agent didn't run the requested tool.
      const output = body.predictions?.filter(p => p.tool === "image-upscale" && p.status === "completed").at(-1)?.results?.[0];
      if (!output || !Number.isInteger(body.credits_used) || body.credits_used! < 1 || body.credits_used! > 8) return { status: "failed" };
      const url = new URL(output);
      if (url.protocol !== "https:" || !(url.hostname === "fashn.ai" || url.hostname.endsWith(".fashn.ai"))) return { status: "failed" };
      return { status: "succeeded", output, credits: body.credits_used };
    },
  };
}
export type FashnUpscaler = ReturnType<typeof createFashnUpscaler>;
