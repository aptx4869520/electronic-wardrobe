// The weather-outfit blind page with pictures (owner, 2026-11-23: "文字搭配比不上圖示"), from
// out/results.json and out/key.json: no model calls, no cost. Pieces with a sample photo show it; the
// rest show their category's line picture in their own colour. Run: node tools/eval/render-blind-visual.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "out");
const { results } = JSON.parse(readFileSync(join(out, "results.json"), "utf8"));
const key = JSON.parse(readFileSync(join(out, "key.json"), "utf8"));

// [Chinese name, category, colour, sample photo]
const PIECES = {
  g1: ["黑色長版羊毛大衣", "outerwear", "#1d1d1b", "black-wool-coat"], g2: ["駝色風衣", "outerwear", "#b8895a"],
  g3: ["石板灰西裝外套", "outerwear", "#5d6670", "slate-blazer"], g4: ["牛仔外套", "outerwear", "#5b7ea6"],
  g5: ["橄欖綠輕羽絨", "outerwear", "#6b7340"], g6: ["白色寬版府綢襯衫", "tops", "#f4f2ec", "white-poplin-shirt"],
  g7: ["海軍藍亞麻襯衫", "tops", "#26344f"], g8: ["螢光綠羅紋針織", "tops", "#b5d334", "acid-rib-knit"],
  g9: ["灰色大學T", "tops", "#9a9a98"], g10: ["黑色 T 恤", "tops", "#1d1d1b"], g11: ["條紋長袖上衣", "tops", "#2c3a5c"],
  g12: ["米白高領毛衣", "tops", "#eee6d3"], g13: ["香檳色細肩帶上衣", "tops", "#e6d3ad"],
  g14: ["石墨灰打褶西裝褲", "bottoms", "#4a4b4d", "graphite-trousers"], g15: ["深藍寬版牛仔褲", "bottoms", "#283a5e", "ink-denim"],
  g16: ["米色卡其褲", "bottoms", "#d8c7a5"], g17: ["黑色寬版短褲", "bottoms", "#1d1d1b"], g18: ["灰褐色百褶中長裙", "bottoms", "#8f8274"],
  g19: ["黑色直筒洋裝", "dresses", "#1d1d1b", "column-dress"], g20: ["鼠尾草綠襯衫洋裝", "dresses", "#9aab8f"],
  g21: ["黑色方頭短靴", "footwear", "#1d1d1b", "square-toe-boots"], g22: ["棕褐色麂皮樂福鞋", "footwear", "#a87a52"],
  g23: ["銀色網布運動鞋", "footwear", "#c4c7cb", "mesh-trainers"], g24: ["白色帆布鞋", "footwear", "#f4f2ec"],
  g25: ["深綠橡膠雨靴", "footwear", "#2f4a37"], g26: ["骨白色托特包", "bags", "#e9e2d2", "structural-tote"],
  g27: ["黑色尼龍斜背包", "bags", "#1d1d1b"], g28: ["炭灰羊毛圍巾", "accessories", "#45464a"],
  g29: ["卡其漁夫帽", "accessories", "#a89a72"], g30: ["銀色手錶", "accessories", "#b9bcc1"],
};
// The closet rail's line pictures (category-icons.tsx).
const ICONS = {
  outerwear: "M5.5 2.5 2.5 4.2v7.3h2M10.5 2.5l3 1.7v7.3h-2M4.5 6v7.5h7V6M5.5 2.5 8 7l2.5-4.5M8 7v6.5M4.5 9.5h7",
  tops: "M5.5 2.5L2.5 4.5l1.5 2.5 1.5-.8v7.3h5V6.2l1.5.8 1.5-2.5-3-2c-.4 1-1.3 1.6-2.5 1.6S5.9 3.5 5.5 2.5z",
  bottoms: "M4.5 2.5h7l1 11h-3L8 7l-1.5 6.5h-3zM4.5 4.5h7",
  dresses: "M6 2.5h4l-.5 3 3 8h-9l3-8zM6.5 5.5h3",
  footwear: "M2.5 6v5.5h11v-1.6c0-1-.7-1.7-1.6-1.9L8 7l-1-1.5H4.5L4 6z",
  bags: "M3 6h10l-.8 7.5H3.8zM5.5 6V4.5a2.5 2.5 0 0 1 5 0V6",
  accessories: "M8 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM8 6.2V8l1.2 1M6.5 4.8L7 2.5h2l.5 2.3M6.5 11.2l.5 2.3h2l.5-2.3",
};
// The order the eval made its scenarios in (weather-outfit-eval.mjs).
const WEATHER = [
  [8, 13, 10], [9, 15, 70], [12, 17, 20], [13, 18, 80], [14, 22, 10], [15, 19, 60], [16, 21, 30], [17, 19, 10],
  [18, 26, 20], [19, 23, 90], [20, 24, 40], [21, 27, 10], [22, 28, 70], [23, 29, 20], [24, 31, 10], [25, 32, 60],
  [26, 33, 30], [27, 34, 80], [11, 20, 0], [28, 35, 50],
];
const PEOPLE = [
  "怕冷・騎機車・喜歡多層次・極簡・常換・「不穿高跟鞋；上班是商務休閒」",
  "怕熱・搭捷運・一件就好・休閒街頭・愛穿最愛",
  "普通・走路・「最近在練習多穿彩色」",
  "開車・喜歡多層次・正式復古・常換",
  "怕冷・走路・一件就好・浪漫・「下雨天不想穿長褲」",
];
const OCCASION = ["日常", "上班", "約會", "運動"];

const escape = (value) => String(value).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const isLight = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 200;
};
function piece(id) {
  const [name, category, colour, photo] = PIECES[id] ?? [id, "tops", "#999999"];
  const picture = photo
    ? `<img src="../../../public/mock/garments/cutouts/${photo}.png" alt="">`
    : `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ICONS[category]}" fill="${colour}" fill-opacity=".9" stroke="${isLight(colour) ? "#b9b4a8" : colour}" stroke-width=".9" stroke-linejoin="round"/></svg>`;
  return `<figure>${picture}<figcaption>${escape(name)}</figcaption></figure>`;
}

const sections = WEATHER.map(([minC, maxC, rain], index) => {
  const id = `s${String(index + 1).padStart(2, "0")}`;
  const columns = ["A", "B", "C"].map((letter) => {
    const row = results.find((entry) => entry.scenario === id && entry.model === key[id][letter]);
    const looks = (row?.looks ?? []).map((look) => `<div class="look"><div class="pieces">${(look.pieces ?? []).map(piece).join("")}</div><p>${escape(look.reason ?? "")}</p></div>`).join("");
    return `<div class="col"><h3>${letter}</h3>${looks || `<p class="bad">這組回覆格式錯誤，讀不出穿搭。</p>`}</div>`;
  }).join("");
  return `<section><h2>情境 ${index + 1}　${minC}～${maxC}°C　降雨 ${rain}%　<b>${OCCASION[index % 4]}</b></h2><p class="who">${PEOPLE[index % 5]}</p><div class="cols">${columns}</div></section>`;
}).join("");

writeFileSync(join(out, "blind-visual.html"), `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>天氣穿搭盲測（附圖）</title>
<style>body{font:14px/1.55 -apple-system,"PingFang TC",sans-serif;margin:24px 16px;background:#efede8;color:#161512}
h1{font-size:20px;margin:0 0 4px}.lead{color:#6f6c66;margin:0 0 24px;font-size:13px}section{margin:0 0 32px}h2{font-size:15px;margin:0}h2 b{font-weight:500;color:#8a6a46}
.who{margin:2px 0 10px;color:#6f6c66;font-size:12px}.cols{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.col{background:#f8f7f3;border-radius:16px;padding:12px;box-shadow:0 1px 2px rgb(0 0 0/5%)}.col h3{margin:0 0 8px;font-size:14px}
.look{padding:10px 0;border-top:1px solid #e6e2d9}.look:first-of-type{border-top:0;padding-top:0}
.pieces{display:flex;flex-wrap:wrap;gap:6px}figure{margin:0;width:64px}figure img,figure svg{display:block;width:64px;height:64px;padding:6px;box-sizing:border-box;border-radius:10px;background:#fff;object-fit:contain}
figcaption{font-size:10px;line-height:1.3;color:#6f6c66;margin-top:3px}.look p{margin:6px 0 0;font-size:12.5px}.bad{color:#a04b3a}
@media(max-width:760px){.cols{grid-template-columns:1fr}}</style>
<h1>天氣穿搭盲測（附圖）</h1><p class="lead">A／B／C 每組隨機對應三個模型。有範例照片的單品顯示照片，其他以類別圖示和該件的顏色表示。</p>${sections}</html>`);
console.log("written", join(out, "blind-visual.html"));
