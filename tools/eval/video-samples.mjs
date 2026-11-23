// Three sample look videos from FASHN's image-to-video (owner approved 2026-11-23, 21 credits, about
// NT$52): 5 s 720p, 5 s 1080p and 10 s 1080p from one finished mannequin look, so the owner can judge
// the Pro video feature (ADR 0103) before it is offered. Writes MP4s and a page to tools/eval/out/videos.
//
// Run: node --env-file=.env.local tools/eval/video-samples.mjs <storage key of a finished look, or a local image> [only=5s-720p]
// A local image keeps its own background; a stored look is a cutout and is put on the site's grey.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const out = join(dirname(fileURLToPath(import.meta.url)), "out", "videos");
mkdirSync(out, { recursive: true });
const key = process.argv[2];
if (!key) throw new Error("Give the storage key of a finished look");
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, FASHN_API_KEY, BUCKET = "garment-images" } = process.env;
if (!FASHN_API_KEY) throw new Error("FASHN_API_KEY is not set");

let source;
if (existsSync(key)) {
  source = readFileSync(key);
} else {
  const stored = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${key}`, { headers: { apikey: SUPABASE_SERVICE_ROLE_KEY } });
  if (!stored.ok) throw new Error(`The look could not be read (${stored.status})`);
  source = Buffer.from(await stored.arrayBuffer());
}
const jpeg = await sharp(source).flatten({ background: "#efede8" }).jpeg({ quality: 92 }).toBuffer();
const only = (process.argv[3] ?? "").replace(/^only=/, "");
const prefix = existsSync(key) ? "person-" : "";
writeFileSync(join(out, existsSync(key) ? "person-source.jpg" : "source.jpg"), jpeg);
const image = `data:image/jpeg;base64,${jpeg.toString("base64")}`;

const headers = { Authorization: `Bearer ${FASHN_API_KEY}`, "Content-Type": "application/json", "User-Agent": "electronic-wardrobe/1.0" };
const SAMPLES = [
  { name: "5s-720p", duration: 5, resolution: "720p", credits: 3 },
  { name: "5s-1080p", duration: 5, resolution: "1080p", credits: 6 },
  { name: "10s-1080p", duration: 10, resolution: "1080p", credits: 12 },
];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const done = [];
for (const sample of SAMPLES.filter((entry) => !only || entry.name === only)) {
  const started = Date.now();
  const run = await fetch("https://api.fashn.ai/v1/run", {
    method: "POST", headers,
    body: JSON.stringify({ model_name: "image-to-video", inputs: { image, duration: sample.duration, resolution: sample.resolution } }),
  });
  const { id, error } = await run.json();
  if (!id) { console.log(sample.name, "not started:", error ?? run.status); continue; }
  let state;
  for (let tries = 0; tries < 120; tries += 1) {
    await wait(5000);
    state = await (await fetch(`https://api.fashn.ai/v1/status/${id}`, { headers })).json();
    if (state.status === "completed" || state.status === "failed") break;
  }
  const seconds = Math.round((Date.now() - started) / 1000);
  const url = Array.isArray(state?.output) ? state.output[0] : null;
  if (state?.status !== "completed" || !url) { console.log(sample.name, "failed after", seconds, "s:", state?.error ?? state?.status); continue; }
  const video = Buffer.from(await (await fetch(url, { headers: { "User-Agent": "electronic-wardrobe/1.0" } })).arrayBuffer());
  writeFileSync(join(out, `${prefix}${sample.name}.mp4`), video);
  done.push({ ...sample, seconds, bytes: video.length });
  console.log(sample.name, "ready in", seconds, "s,", Math.round(video.length / 1024), "KB");
}
if (!prefix) writeFileSync(join(out, "index.html"), `<!doctype html><meta charset="utf-8"><title>穿搭影片樣片</title>
<style>body{margin:24px;background:#efede8;font:14px/1.5 -apple-system,"PingFang TC",sans-serif}.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}figure{margin:0;background:#f6f5f1;border-radius:16px;padding:12px}video,img{width:100%;border-radius:10px;background:#e4e1da}figcaption{margin-top:8px;color:#555}</style>
<h1>穿搭影片樣片（FASHN image-to-video）</h1><div class="row"><figure><img src="source.jpg"><figcaption>原圖</figcaption></figure>
${done.map((d) => `<figure><video src="${d.name}.mp4" controls loop muted playsinline></video><figcaption>${d.duration} 秒 · ${d.resolution} · ${d.credits} credits · 生成 ${d.seconds} 秒 · ${Math.round(d.bytes / 1024)} KB</figcaption></figure>`).join("")}</div>`);
console.log("page:", join(out, "index.html"));
