// Bounded Agent operations for tools with no documented single-task endpoint.
export type AgentTask = "face-swap" | "packshot";
export interface AgentImageState { readonly status: "running" | "failed" | "succeeded"; readonly output?: string; readonly credits?: number }
const prompts: Record<AgentTask, string> = {
  "face-swap": "Create exactly one image. Replace only the face in the first image with the identity in the second image. Preserve the first image's body, outfit, pose, hair, background, lighting, framing and expression. Use one generate-image operation. Do not upscale, create variations or remove the background.",
  packshot: "Create exactly one clean flat-lay catalog packshot of the single product in the first image, on a plain white background. Preserve its visible view, silhouette, colors, patterns, logos, text, seams and fabric. Keep the entire product in frame. Remove the person, hanger, hooks and surrounding objects. Do not invent unseen sides. Use one generate-image operation. Do not upscale, create variations or remove the white background.",
};
export function createFashnImageAgent(apiKey: string, request: typeof fetch = fetch) {
  const headers = { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
  const api = "https://api.fashn.ai/v1";
  return {
    async start(task: AgentTask, images: readonly string[]): Promise<string> {
      if (images.length !== (task === "face-swap" ? 2 : 1)) throw new Error("Missing input image");
      const response = await request(`${api}/agent/images/run`, { method: "POST", headers, signal: AbortSignal.timeout(30_000), body: JSON.stringify({ images, generation_mode: "fast", resolution: "1k", prompt: prompts[task] }) });
      const body = await response.json() as { id?: unknown };
      if (!response.ok || typeof body.id !== "string" || !body.id) throw new Error("Image agent unavailable");
      return body.id;
    },
    async check(id: string): Promise<AgentImageState> {
      const response = await request(`${api}/agent/status/${encodeURIComponent(id)}`, { headers, signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new Error("Image agent status unavailable");
      const body = await response.json() as { status?: string; credits_used?: number; predictions?: { tool?: string; status?: string; results?: string[] }[] };
      if (["failed", "canceled"].includes(body.status ?? "")) return { status: "failed" };
      if (body.status !== "completed") return { status: "running" };
      const last = body.predictions?.filter(p => p.status === "completed").at(-1);
      const output = last?.tool === "generate-image" ? last.results?.[0] : undefined;
      if (!output || !Number.isInteger(body.credits_used) || body.credits_used! < 1 || body.credits_used! > 8) return { status: "failed" };
      const url = new URL(output);
      if (url.protocol !== "https:" || url.username || url.password || !(url.hostname === "fashn.ai" || url.hostname.endsWith(".fashn.ai"))) return { status: "failed" };
      return { status: "succeeded", output, credits: body.credits_used };
    },
  };
}
export type FashnImageAgent = ReturnType<typeof createFashnImageAgent>;
