// "Change the scene" samples (owner approved 2026-11-23; ADR 0103 item 7): a member's outfit photo
// re-rendered with the lighting, setting and mood of a reference photograph, on three Replicate
// multi-image models, two pairs each, for the owner to choose. Free Unsplash references and outfit
// photos live in tools/eval/out (not committed).
//
// Run: node --env-file=.env.local tools/eval/scene-samples.mjs
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const sharp = createRequire(join(repo, "package.json"))("sharp");
const out = join(repo, "tools", "eval", "out", "scenes");
mkdirSync(out, { recursive: true });
const token = process.env.REPLICATE_API_TOKEN;
if (!token) throw new Error("REPLICATE_API_TOKEN is not set");
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

const jpeg = async (path, width = 1024) => sharp(readFileSync(path)).resize({ width, withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
const uri = (bytes) => `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;

const PAIRS = [
  { name: "a", label: "實拍照 × 黃金時刻街道", outfit: join(repo, "tools/eval/out/videos/person/unsplash-f1bGNPDeDO0.jpg"), reference: join(out, "ref-golden-hour.jpg") },
  { name: "b", label: "生成照 × 夜晚霓虹街景", outfit: join(repo, "tools/eval/out/videos/hd-2k-check.jpg"), reference: join(out, "ref-neon-night.jpg") },
];
const PROMPT = "The first image is a person's outfit photo; the second is a reference photograph. Re-render the first image so the person stands in a setting like the second image, with the second image's lighting direction, colour temperature, shadows and mood. Keep the person's face, hair, body, pose and every piece of clothing and footwear exactly as in the first image. Do not add anyone from the second image. A photorealistic full-length fashion photograph, the whole person from head to feet in frame.";
const MODELS = [
  { id: "google/nano-banana", input: (o, r) => ({ prompt: PROMPT, image_input: [o, r], aspect_ratio: "match_input_image", output_format: "jpg" }) },
  { id: "google/nano-banana-pro", input: (o, r) => ({ prompt: PROMPT, image_input: [o, r], aspect_ratio: "match_input_image", resolution: "2K", output_format: "jpg" }) },
  { id: "flux-kontext-apps/multi-image-kontext-pro", input: (o, r) => ({ prompt: PROMPT, input_image_1: o, input_image_2: r, aspect_ratio: "match_input_image", output_format: "jpg" }) },
];

async function run(model, pair) {
  const file = `result-${pair.name}-${model.id.split("/")[1]}.jpg`;
  // Made already (a run cut short by Replicate's rate limit is picked up again).
  if (existsSync(join(out, file))) {
    const meta = await sharp(readFileSync(join(out, file))).metadata();
    return { model: model.id, pair: pair.name, file, size: `${meta.width}×${meta.height}` };
  }
  const started = Date.now();
  const body = JSON.stringify({ input: model.input(uri(await jpeg(pair.outfit)), uri(await jpeg(pair.reference))) });
  let prediction;
  // Under US$5 of credit Replicate allows one new prediction at a time: wait as it says, then again.
  for (let tries = 0; tries < 8; tries += 1) {
    prediction = await (await fetch(`https://api.replicate.com/v1/models/${model.id}/predictions`, { method: "POST", headers, body })).json();
    if (prediction.status !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, ((prediction.retry_after ?? 10) + 2) * 1000));
  }
  if (!prediction.id) return { model: model.id, pair: pair.name, error: JSON.stringify(prediction).slice(0, 300) };
  while (!["succeeded", "failed", "canceled"].includes(prediction.status)) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    prediction = await (await fetch(`https://api.replicate.com/v1/predictions/${prediction.id}`, { headers })).json();
  }
  const seconds = Math.round((Date.now() - started) / 1000);
  if (prediction.status !== "succeeded") return { model: model.id, pair: pair.name, seconds, error: String(prediction.error ?? prediction.status) };
  const url = Array.isArray(prediction.output) ? prediction.output[0] : prediction.output;
  const bytes = Buffer.from(await (await fetch(url)).arrayBuffer());
  writeFileSync(join(out, file), bytes);
  const meta = await sharp(bytes).metadata();
  return { model: model.id, pair: pair.name, seconds, file, size: `${meta.width}×${meta.height}`, predictSeconds: prediction.metrics?.predict_time };
}

const results = [];
for (const pair of PAIRS) for (const model of MODELS) results.push(await run(model, pair));
for (const result of results) console.log(JSON.stringify(result));
for (const pair of PAIRS) writeFileSync(join(out, `outfit-${pair.name}.jpg`), await jpeg(pair.outfit, 800));
writeFileSync(join(out, "index.html"), `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>換場景樣稿</title>
<style>body{margin:24px 16px;background:#efede8;font:14px/1.5 -apple-system,"PingFang TC",sans-serif;color:#161512}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:24px 0 10px}p.lead{color:#6f6c66;margin:0 0 12px;font-size:13px}
.row{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}figure{margin:0;background:#f8f7f3;border-radius:14px;padding:8px}img{width:100%;border-radius:10px;display:block}figcaption{margin-top:6px;font-size:12px;color:#6f6c66}figcaption b{color:#161512;font-weight:500}</style>
<h1>換場景樣稿：三個模型比較</h1><p class="lead">每組前兩張是輸入（穿搭照、參考照），後三張是三個模型的結果。看人和衣服有沒有保留、光線和氛圍像不像參考照。</p>
${PAIRS.map((pair) => `<h2>${pair.label}</h2><div class="row"><figure><img src="outfit-${pair.name}.jpg"><figcaption><b>穿搭照</b></figcaption></figure><figure><img src="${pair.reference.split("/").pop()}"><figcaption><b>參考照</b></figcaption></figure>
${results.filter((r) => r.pair === pair.name).map((r) => `<figure>${r.file ? `<img src="${r.file}">` : `<p>失敗：${r.error}</p>`}<figcaption><b>${r.model}</b><br>${r.size ?? ""} · ${r.seconds ?? "?"} 秒</figcaption></figure>`).join("")}</div>`).join("")}</html>`);
console.log("page:", join(out, "index.html"));
