// Re-renders the weather-outfit blind page in Chinese from out/results.json and out/key.json (no model
// calls, no cost): Chinese piece names, weather and headings; the models' reasons stay as they wrote them.
// Run: node tools/eval/render-blind-zh.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "out");
const { results } = JSON.parse(readFileSync(join(out, "results.json"), "utf8"));
const key = JSON.parse(readFileSync(join(out, "key.json"), "utf8"));

const NAMES = {
  g1: "黑色長版羊毛大衣", g2: "駝色風衣", g3: "石板灰西裝外套", g4: "牛仔外套", g5: "橄欖綠輕羽絨",
  g6: "白色寬版府綢襯衫", g7: "海軍藍亞麻襯衫", g8: "螢光綠羅紋針織", g9: "灰色大學T", g10: "黑色 T 恤",
  g11: "條紋長袖上衣", g12: "米白高領毛衣", g13: "香檳色絲質細肩帶上衣", g14: "石墨灰打褶西裝褲",
  g15: "深藍寬版牛仔褲", g16: "米色卡其褲", g17: "黑色寬版短褲", g18: "灰褐色百褶中長裙",
  g19: "黑色直筒洋裝", g20: "鼠尾草綠亞麻襯衫洋裝", g21: "黑色方頭短靴", g22: "棕褐色麂皮樂福鞋",
  g23: "銀色機能網布運動鞋", g24: "白色帆布鞋", g25: "深綠橡膠雨靴", g26: "骨白色托特包",
  g27: "黑色尼龍斜背包", g28: "炭灰羊毛圍巾", g29: "卡其漁夫帽", g30: "銀色手錶",
};

// The scenarios' weather, in the order the first script made them.
const WEATHER = [
  [8, 13, 10], [9, 15, 70], [12, 17, 20], [13, 18, 80], [14, 22, 10], [15, 19, 60], [16, 21, 30], [17, 19, 10],
  [18, 26, 20], [19, 23, 90], [20, 24, 40], [21, 27, 10], [22, 28, 70], [23, 29, 20], [24, 31, 10], [25, 32, 60],
  [26, 33, 30], [27, 34, 80], [11, 20, 0], [28, 35, 50],
];

const escape = (value) => String(value).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const sections = WEATHER.map(([minC, maxC, rain], index) => {
  const id = `s${String(index + 1).padStart(2, "0")}`;
  const columns = ["A", "B", "C"].map((letter) => {
    const row = results.find((entry) => entry.scenario === id && entry.model === key[id][letter]);
    const looks = (row?.looks ?? []).map((look, n) => `<div class="look"><p><span>第 ${n + 1} 套</span>${(look.pieces ?? []).map((pid) => escape(NAMES[pid] ?? pid)).join("、")}</p><small>${escape(look.reason ?? "")}</small></div>`).join("");
    return `<div class="col"><h3>${letter}</h3>${looks || `<pre>${escape(row?.text ?? "")}</pre>`}</div>`;
  }).join("");
  const notes = [maxC - minC >= 8 ? "溫差大" : null, rain >= 50 ? "可能下雨" : null].filter(Boolean).join("・");
  return `<section><h2>情境 ${index + 1}　${minC}～${maxC}°C　降雨機率 ${rain}%${notes ? `　<em>${notes}</em>` : ""}</h2><div class="cols">${columns}</div></section>`;
}).join("");

writeFileSync(join(out, "blind-zh.html"), `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>天氣穿搭盲測</title>
<style>body{font:14px/1.6 -apple-system,"PingFang TC",sans-serif;margin:24px;background:#f1efe9;color:#161512}
h1{font-size:20px}.lead{color:#666;margin:0 0 24px}section{margin:0 0 28px}h2{font-size:16px}h2 em{font-style:normal;color:#b0835a;font-size:13px}
.cols{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.col{background:#fff;border-radius:12px;padding:12px}
.col h3{margin:0 0 8px}.look{margin:0 0 12px}.look p{margin:0;font-weight:600}.look p span{display:inline-block;margin-right:6px;color:#999;font-weight:400;font-size:12px}
.look small{color:#666}@media(max-width:760px){.cols{grid-template-columns:1fr}}</style>
<h1>天氣穿搭盲測：三個模型</h1>
<p class="lead">每個情境的 A、B、C 是三個不同模型，順序每組都隨機。理由是模型原本寫的英文。挑你最喜歡的一欄，最後再對答案。</p>${sections}</html>`);
console.log("written", join(out, "blind-zh.html"));
