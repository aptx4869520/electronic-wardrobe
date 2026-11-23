// Six sample photo try-ons, one person and one shirt on six backgrounds, for the owner to choose which
// backgrounds to offer (ADR 0103; approved 2026-11-23, about 30 FASHN credits). The white studio is the
// app's current portrait step; the others give FASHN a photo as background_reference.
// Backgrounds are free Unsplash photos kept in tools/eval/out/backgrounds/ (not committed).
//
// Run: node --env-file=.env.local tools/eval/background-samples.mjs
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const sharp = createRequire(join(repo, "package.json"))("sharp");
const out = join(repo, "tools", "eval", "out", "backgrounds");
mkdirSync(out, { recursive: true });
const key = process.env.FASHN_API_KEY;
if (!key) throw new Error("FASHN_API_KEY is not set");
const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "User-Agent": "electronic-wardrobe/1.0" };
const uri = (bytes) => `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;

// The app's white cyclorama (white-studio-reference.ts).
const WHITE = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="1024" viewBox="0 0 768 1024"><defs><linearGradient id="cove" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.58" stop-color="#fdfdfc"/><stop offset="0.77" stop-color="#f2f2f0"/><stop offset="0.9" stop-color="#fafaf9"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs><rect width="768" height="1024" fill="url(#cove)"/></svg>`;
const BASE = "Create a realistic full-length fashion photograph of the person identified by face_reference, wearing the referenced product. Match the face identity, skin tone and hair from the reference; do not copy its background or crop. Show the entire person, head and feet, in a natural relaxed front-facing standing pose with arms slightly clear of the torso. The person is fully dressed.";
const STUDIO = " Use a bright white seamless cyclorama studio wall curving continuously into a white floor, soft diffused lighting and subtle natural contact shadows. No hard horizon, visible corners, props, text or frames. Use background_reference for the empty studio setting. Match the product's colour, fabric, details and shape.";
const SCENE = " Place the person in the setting of background_reference, standing on its ground at a natural scale, with light, shadows and colour that match the scene. Keep the setting as it is, with no other people, text or frames. Match the product's colour, fabric, details and shape.";

const BACKGROUNDS = [
  { name: "white-studio", label: "白色棚拍（現行）", image: await sharp(Buffer.from(WHITE)).jpeg({ quality: 92 }).toBuffer(), prompt: BASE + STUDIO },
  ...[["beige-studio", "米色棚拍"], ["street", "城市街景"], ["cafe", "咖啡廳"], ["window-room", "窗邊房間"], ["park", "公園步道"]].map(([name, label]) => ({
    name, label, prompt: BASE + SCENE,
    image: null,
  })),
];
for (const background of BACKGROUNDS) {
  if (!background.image) {
    background.image = await sharp(readFileSync(join(out, `${background.name}.jpg`))).resize(768, 1024, { fit: "cover" }).jpeg({ quality: 90 }).toBuffer();
  }
}
const face = await sharp(readFileSync(join(repo, "tools/eval/out/videos/person/unsplash-f1bGNPDeDO0.jpg"))).resize({ width: 1024 }).jpeg({ quality: 88 }).toBuffer();
const product = await sharp(readFileSync(join(repo, "public/mock/garments/cutouts/white-poplin-shirt.png"))).flatten({ background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer();

async function generate(background) {
  const run = await fetch("https://api.fashn.ai/v1/run", { method: "POST", headers, body: JSON.stringify({ model_name: "product-to-model", inputs: {
    face_reference: uri(face), face_reference_mode: "match_reference", background_reference: uri(background.image), aspect_ratio: "3:4",
    product_image: uri(product), prompt: background.prompt, generation_mode: "balanced", resolution: "1k", output_format: "jpeg", seed: 42,
  } }) });
  const { id, error } = await run.json();
  if (!id) return { ...background, error: JSON.stringify(error ?? run.status) };
  const started = Date.now();
  for (let tries = 0; tries < 60; tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const state = await (await fetch(`https://api.fashn.ai/v1/status/${id}`, { headers })).json();
    if (state.status === "failed") return { ...background, error: JSON.stringify(state.error ?? "failed") };
    if (state.status === "completed") {
      const bytes = Buffer.from(await (await fetch(state.output[0], { headers: { "User-Agent": "electronic-wardrobe/1.0" } })).arrayBuffer());
      writeFileSync(join(out, `result-${background.name}.jpg`), bytes);
      return { ...background, seconds: Math.round((Date.now() - started) / 1000) };
    }
  }
  return { ...background, error: "timed out" };
}

const results = await Promise.all(BACKGROUNDS.map(generate));
for (const result of results) console.log(result.name, result.error ?? `${result.seconds}s`);
writeFileSync(join(out, "index.html"), `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>背景樣稿</title>
<style>body{margin:24px 16px;background:#efede8;font:14px/1.5 -apple-system,"PingFang TC",sans-serif;color:#161512}h1{font-size:20px;margin:0 0 4px}p.lead{color:#6f6c66;margin:0 0 20px;font-size:13px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}figure{margin:0;background:#f8f7f3;border-radius:16px;padding:10px;box-shadow:0 1px 2px rgb(0 0 0/6%)}
.pair{display:grid;grid-template-columns:1fr 64px;gap:8px;align-items:end}.pair img{width:100%;border-radius:10px;display:block}.pair img.ref{opacity:.9}figcaption{margin-top:8px;font-weight:500}</style>
<h1>照片試穿背景樣稿</h1><p class="lead">同一個人、同一件白襯衫，換 6 種背景。右下小圖是給 FASHN 的背景參考。</p><div class="grid">
${results.map((r) => `<figure><div class="pair">${r.error ? `<p>失敗：${r.error}</p>` : `<img src="result-${r.name}.jpg" alt="">`}<img class="ref" src="${r.name === "white-studio" ? "" : `${r.name}.jpg`}" alt=""></div><figcaption>${r.label}</figcaption></figure>`).join("")}
</div></html>`);
console.log("page:", join(out, "index.html"));
