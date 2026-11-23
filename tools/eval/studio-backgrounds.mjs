// Clean studio backgrounds for photo try-ons (owner, 2026-11-23: "不同風格的乾淨空景 像是不同風格的室內棚
// 不用有物件"). Each is drawn here, a wall curving into a floor with soft light and no objects, then one
// person and one shirt are put in front of each by FASHN, for the owner to choose. About 5 credits each.
// The white studio's sample comes from background-samples.mjs.
//
// Run: node --env-file=.env.local tools/eval/studio-backgrounds.mjs
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const sharp = createRequire(join(repo, "package.json"))("sharp");
const out = join(repo, "tools", "eval", "out", "studios");
mkdirSync(out, { recursive: true });

// A cyclorama: the wall's colour at the top, a soft cove where it meets the floor, light falling off
// to the sides. `grain` adds a fine texture (concrete, paper).
function studio({ top, mid, cove, floor, edge, grain = 0 }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="1024" viewBox="0 0 768 1024">
<defs>
<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="${top}"/><stop offset="0.55" stop-color="${mid}"/>
<stop offset="0.74" stop-color="${cove}"/><stop offset="0.86" stop-color="${floor}"/><stop offset="1" stop-color="${floor}"/></linearGradient>
<radialGradient id="light" cx="0.5" cy="0.42" r="0.75"><stop offset="0.45" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="${edge}" stop-opacity="0.55"/></radialGradient>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope="${grain}"/></feComponentTransfer></filter>
</defs>
<rect width="768" height="1024" fill="url(#wall)"/>
<rect width="768" height="1024" fill="url(#light)"/>
${grain ? '<rect width="768" height="1024" filter="url(#grain)" opacity="1"/>' : ""}
</svg>`;
}

// Daylight through a window out of frame: two soft slanted panes of light on a warm off-white wall.
function windowLight() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="1024" viewBox="0 0 768 1024">
<defs>
<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9e4da"/><stop offset="0.6" stop-color="#e2dccf"/><stop offset="0.76" stop-color="#d6cfc1"/><stop offset="0.88" stop-color="#ddd6c9"/><stop offset="1" stop-color="#ddd6c9"/></linearGradient>
<linearGradient id="dim" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a8172" stop-opacity="0.32"/><stop offset="0.55" stop-color="#8a8172" stop-opacity="0"/></linearGradient>
<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="22"/></filter>
</defs>
<rect width="768" height="1024" fill="url(#wall)"/>
<rect width="768" height="1024" fill="url(#dim)"/>
<g filter="url(#soft)" fill="#fffaf0" opacity="0.75">
<polygon points="430,120 610,160 560,560 380,520"/><polygon points="640,170 760,196 720,600 600,572"/>
<polygon points="300,760 560,790 640,900 380,880" opacity="0.6"/>
</g>
</svg>`;
}

const STUDIOS = [
  { name: "warm-beige", label: "暖米色棚", svg: studio({ top: "#eadfce", mid: "#e6d9c5", cove: "#dccdb6", floor: "#e3d6c2", edge: "#b9a688" }),
    words: "a warm beige seamless studio backdrop" },
  { name: "concrete-grey", label: "淺灰水泥棚", svg: studio({ top: "#d9d8d5", mid: "#d2d1cd", cove: "#c4c3bf", floor: "#cfcdc9", edge: "#8f8d88", grain: 0.18 }),
    words: "a light grey concrete studio wall and floor with a fine natural texture" },
  { name: "charcoal", label: "炭灰深色棚", svg: studio({ top: "#4a4947", mid: "#43423f", cove: "#383735", floor: "#403f3c", edge: "#1c1b1a", grain: 0.08 }),
    words: "a deep charcoal seamless studio backdrop with soft directional light" },
  { name: "black", label: "黑色棚", svg: studio({ top: "#161616", mid: "#121212", cove: "#0c0c0c", floor: "#101010", edge: "#000000", grain: 0.05 }),
    words: "a pure black seamless studio backdrop, the person lit by a soft key light with a gentle rim light separating them from the black" },
  { name: "window-light", label: "窗光棚", svg: windowLight(),
    words: "a warm off-white studio wall in soft natural daylight from a window out of frame, slanted panes of sunlight and soft shadows falling on the wall and floor" },
  // Like FASHN's own showcase (owner, 2026-11-23: brighter and cleaner, the new default).
  { name: "bright-white", label: "明亮白棚（新預設）", svg: studio({ top: "#f7f8fa", mid: "#f4f5f7", cove: "#eceef1", floor: "#f2f3f5", edge: "#d5d8dd" }),
    words: "a bright high-key pure white seamless studio, large soft boxes lighting the person evenly from the front so the face is bright with very soft shadows, a crisp clean commercial fashion look with only a faint soft shadow under the feet" },
];
// Only the studios not made yet run (owner, 2026-11-23: black and window light added; the rest kept).
const ONLY = (process.argv[2] ?? "").split(",").filter(Boolean);

const key = process.env.FASHN_API_KEY;
if (!key) throw new Error("FASHN_API_KEY is not set");
const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "User-Agent": "electronic-wardrobe/1.0" };
const uri = (bytes) => `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;
const BASE = "Create a realistic full-length fashion photograph of the person identified by face_reference, wearing the referenced product. Match the face identity, skin tone and hair from the reference; do not copy its background or crop. Show the entire person, head and feet, in a natural relaxed front-facing standing pose with arms slightly clear of the torso. The person is fully dressed.";
const face = await sharp(readFileSync(join(repo, "tools/eval/out/videos/person/unsplash-f1bGNPDeDO0.jpg"))).resize({ width: 1024 }).jpeg({ quality: 88 }).toBuffer();
const product = await sharp(readFileSync(join(repo, "public/mock/garments/cutouts/white-poplin-shirt.png"))).flatten({ background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer();

async function generate(studioEntry) {
  const image = await sharp(Buffer.from(studioEntry.svg)).jpeg({ quality: 92 }).toBuffer();
  writeFileSync(join(out, `${studioEntry.name}.jpg`), image);
  const prompt = `${BASE} Use ${studioEntry.words}, the wall curving continuously into the floor, soft diffused lighting and subtle natural contact shadows. No hard horizon, visible corners, props, furniture, text or frames. Use background_reference for the empty studio setting. Match the product's colour, fabric, details and shape.`;
  const run = await fetch("https://api.fashn.ai/v1/run", { method: "POST", headers, body: JSON.stringify({ model_name: "product-to-model", inputs: {
    face_reference: uri(face), face_reference_mode: "match_reference", background_reference: uri(image), aspect_ratio: "3:4",
    product_image: uri(product), prompt, generation_mode: "balanced", resolution: "1k", output_format: "jpeg", seed: 42,
  } }) });
  const { id, error } = await run.json();
  if (!id) return { ...studioEntry, error: JSON.stringify(error ?? run.status) };
  for (let tries = 0; tries < 60; tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const state = await (await fetch(`https://api.fashn.ai/v1/status/${id}`, { headers })).json();
    if (state.status === "failed") return { ...studioEntry, error: JSON.stringify(state.error ?? "failed") };
    if (state.status === "completed") {
      writeFileSync(join(out, `result-${studioEntry.name}.jpg`), Buffer.from(await (await fetch(state.output[0], { headers: { "User-Agent": "electronic-wardrobe/1.0" } })).arrayBuffer()));
      return studioEntry;
    }
  }
  return { ...studioEntry, error: "timed out" };
}

const results = await Promise.all(STUDIOS.map((entry) => (ONLY.length && !ONLY.includes(entry.name) ? Promise.resolve(entry) : generate(entry))));
for (const result of results) console.log(result.name, result.error ?? "ready");
const white = existsSync(join(repo, "tools/eval/out/backgrounds/result-white-studio.jpg"));
const cards = [
  ...(white ? [`<figure><div class="pair"><img src="../backgrounds/result-white-studio.jpg" alt=""><span class="swatch" style="background:#fafaf9"></span></div><figcaption>白色棚拍（現行）</figcaption></figure>`] : []),
  ...results.filter((r) => existsSync(join(out, `result-${r.name}.jpg`)) || r.error).map((r) => `<figure><div class="pair">${r.error ? `<p>失敗：${r.error}</p>` : `<img src="result-${r.name}.jpg" alt="">`}<img class="ref" src="${r.name}.jpg" alt=""></div><figcaption>${r.label}</figcaption></figure>`),
];
writeFileSync(join(out, "index.html"), `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>棚拍背景樣稿</title>
<style>body{margin:24px 16px;background:#efede8;font:14px/1.5 -apple-system,"PingFang TC",sans-serif;color:#161512}h1{font-size:20px;margin:0 0 4px}p.lead{color:#6f6c66;margin:0 0 20px;font-size:13px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}figure{margin:0;background:#f8f7f3;border-radius:16px;padding:10px;box-shadow:0 1px 2px rgb(0 0 0/6%)}
.pair{display:grid;grid-template-columns:1fr 56px;gap:8px;align-items:end}.pair img{width:100%;border-radius:10px;display:block}.swatch{display:block;height:75px;border-radius:8px;border:1px solid #e3e0d8}figcaption{margin-top:8px;font-weight:500}</style>
<h1>照片試穿：棚拍背景樣稿</h1><p class="lead">同一個人、同一件白襯衫，換 6 種乾淨的攝影棚，沒有任何物件。右下小圖是畫給 FASHN 的背景參考。</p><div class="grid">${cards.join("")}</div></html>`);
console.log("page:", join(out, "index.html"));
