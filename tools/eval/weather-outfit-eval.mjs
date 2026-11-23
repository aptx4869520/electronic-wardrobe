// Blind comparison of Claude Haiku 5.5, Sonnet 5.5 and Opus 5.5 for the paid weather-outfit pick
// (owner, 2026-11-23). Prompt v2 (2026-11-23): the member's preferences, the occasion and Chinese reasons. Runs 20 scenarios through each model with the same prompt, records tokens, cost
// and time, and writes an HTML page where the three answers per scenario are shuffled as A / B / C
// (the key is in a separate JSON file). Costs real money: about NT$30-75 for one full run.
//
// Run: node --env-file=.env.local tools/eval/weather-outfit-eval.mjs
// Needs ANTHROPIC_API_KEY (or an `ant auth login` profile) and @anthropic-ai/sdk installed.
import Anthropic from "@anthropic-ai/sdk";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "out");
mkdirSync(out, { recursive: true });

// Prices per million tokens (Claude API reference, cached 2026-11-03), and NT$ per US$.
const MODELS = [
  { id: "claude-haiku-5-5", input: 0.10, output: 0.50 },
  { id: "claude-sonnet-5-5", input: 2.00, output: 10.00 },
  { id: "claude-opus-5-5", input: 4.00, output: 20.00 },
];
const TWD_PER_USD = 33;

const WARDROBE = [
  ["Long wool coat", "outerwear", "black", "wool"], ["Camel trench", "outerwear", "camel", "cotton"],
  ["Slate blazer", "outerwear", "slate", "wool blend"], ["Denim jacket", "outerwear", "mid blue", "denim"],
  ["Light puffer", "outerwear", "olive", "nylon"], ["Oversized poplin shirt", "tops", "white", "cotton"],
  ["Navy linen shirt", "tops", "navy", "linen"], ["Acid rib knit", "tops", "acid green", "wool"],
  ["Grey crew sweatshirt", "tops", "grey", "cotton"], ["Black tee", "tops", "black", "cotton"],
  ["Striped long-sleeve", "tops", "navy/white", "cotton"], ["Cream turtleneck", "tops", "cream", "merino"],
  ["Silk camisole", "tops", "champagne", "silk"], ["Graphite pleated trousers", "bottoms", "graphite", "wool"],
  ["Wide ink denim", "bottoms", "ink blue", "denim"], ["Beige chinos", "bottoms", "beige", "cotton"],
  ["Black wide shorts", "bottoms", "black", "cotton"], ["Pleated midi skirt", "bottoms", "taupe", "polyester"],
  ["Column dress", "dresses", "black", "viscose"], ["Linen shirt dress", "dresses", "sage", "linen"],
  ["Square-toe boots", "footwear", "black", "leather"], ["Suede loafers", "footwear", "tan", "suede"],
  ["Technical mesh trainers", "footwear", "silver", "mesh"], ["White canvas sneakers", "footwear", "white", "canvas"],
  ["Rubber rain boots", "footwear", "dark green", "rubber"], ["Structural tote", "bags", "bone", "leather"],
  ["Nylon crossbody", "bags", "black", "nylon"], ["Wool scarf", "accessories", "charcoal", "wool"],
  ["Bucket hat", "accessories", "khaki", "cotton"], ["Silver watch", "accessories", "silver", "metal"],
].map(([name, category, color, material], index) => ({ id: `g${index + 1}`, name, category, color, material }));

const WEATHER = [
  [8, 13, 10], [9, 15, 70], [12, 17, 20], [13, 18, 80], [14, 22, 10], [15, 19, 60], [16, 21, 30], [17, 19, 10],
  [18, 26, 20], [19, 23, 90], [20, 24, 40], [21, 27, 10], [22, 28, 70], [23, 29, 20], [24, 31, 10], [25, 32, 60],
  [26, 33, 30], [27, 34, 80], [11, 20, 0], [28, 35, 50],
];
// Preferences as Settings saves them (outfit_preferences), cycled so each model meets every kind.
const PREFERENCES = [
  { sensitivity: "cold", commute: "scooter", layering: "layers", styles: ["minimal"], rotation: "rotate", notes: "不穿高跟鞋；上班是商務休閒。" },
  { sensitivity: "warm", commute: "transit", layering: "single", styles: ["casual", "street"], rotation: "favourites", notes: null },
  { sensitivity: "normal", commute: "walk", layering: null, styles: [], rotation: null, notes: "最近在練習多穿彩色。" },
  { sensitivity: null, commute: "car", layering: "layers", styles: ["formal", "vintage"], rotation: "rotate", notes: null },
  { sensitivity: "cold", commute: "walk", layering: "single", styles: ["romantic"], rotation: null, notes: "下雨天不想穿長褲。" },
];
const OCCASIONS = ["everyday", "work", "date", "active"];
const SCENARIOS = WEATHER.map(([minC, maxC, rain], index) => ({
  id: `s${String(index + 1).padStart(2, "0")}`,
  weather: { minC, maxC, rainChance: rain },
  preferences: PREFERENCES[index % PREFERENCES.length],
  occasion: OCCASIONS[index % OCCASIONS.length],
  // Three pieces worn in the last 3 days, which the rules keep out.
  recentlyWorn: [WARDROBE[(index * 7) % 30].id, WARDROBE[(index * 11 + 3) % 30].id, WARDROBE[(index * 13 + 5) % 30].id],
}));

const SYSTEM = `You pick outfits for today from the member's own wardrobe for a wardrobe app in Taiwan.
Rules, all of them:
1. A complete look: a top and bottoms, or a dress; plus shoes. Outerwear is required when the low is below 17°C. A bag or an accessory is optional.
2. Layers by temperature: low below 12°C a warm coat; 12-17°C a jacket; 17-22°C a light layer; 22°C and up short sleeves; 30°C and up light and airy. A swing of 8°C or more needs a layer that comes off; name it.
3. Chance of rain 50% or more: no suede or canvas shoes; prefer outerwear.
4. Never a piece worn in the last 3 days.
5. At most three colour families in one look; one statement piece at most.
6. The member's preferences: sensitivity "cold" dresses as if 3°C colder, "warm" as if 3°C warmer. Commute "scooter": no mini skirts, prefer trousers and a wind-proof layer; "walk" or "transit": comfortable shoes, no heels. Layering "layers" prefers two light layers to one heavy piece; "single" the opposite. Lean to the styles they like. Rotation "rotate" favours pieces not worn lately; "favourites" may repeat loved ones. Respect their notes.
7. The occasion: work leans formal or smart casual; date a little dressier; active sporty and easy to move in; everyday any.
8. Three looks that differ in their main pieces.
Answer with JSON only: {"looks":[{"pieces":["<id>",...],"reason":"<one sentence in Traditional Chinese, at most 40 characters, telling the member why it suits today>"}, three looks]}.`;

function prompt(scenario) {
  return JSON.stringify({ weather: scenario.weather, occasion: scenario.occasion, preferences: scenario.preferences, recentlyWorn: scenario.recentlyWorn, wardrobe: WARDROBE });
}

const client = new Anthropic();
const results = [];
for (const scenario of SCENARIOS) {
  for (const model of MODELS) {
    const started = Date.now();
    const response = await client.messages.create({
      model: model.id,
      max_tokens: 8000,
      output_config: { effort: "medium" },
      system: SYSTEM,
      messages: [{ role: "user", content: prompt(scenario) }],
    });
    const ms = Date.now() - started;
    const text = response.content.filter((block) => block.type === "text").map((block) => block.text).join("");
    const usage = response.usage;
    const usd = (usage.input_tokens * model.input + usage.output_tokens * model.output) / 1e6;
    let looks = null;
    try { looks = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)).looks; } catch { /* kept as text */ }
    results.push({ scenario: scenario.id, model: model.id, ms, inputTokens: usage.input_tokens, outputTokens: usage.output_tokens, usd, twd: usd * TWD_PER_USD, stopReason: response.stop_reason, looks, text });
    console.log(`${scenario.id} ${model.id} ${ms}ms in=${usage.input_tokens} out=${usage.output_tokens} NT$${(usd * TWD_PER_USD).toFixed(2)}`);
  }
}

// Rule checks a program can make, per look.
const byId = new Map(WARDROBE.map((piece) => [piece.id, piece]));
function check(scenario, look) {
  const pieces = (look?.pieces ?? []).map((id) => byId.get(id)).filter(Boolean);
  const has = (category) => pieces.some((piece) => piece.category === category);
  const problems = [];
  if (!(has("dresses") || (has("tops") && has("bottoms")))) problems.push("not a full look");
  if (!has("footwear")) problems.push("no shoes");
  if (scenario.weather.minC < 17 && !has("outerwear")) problems.push("no outerwear in the cold");
  if (scenario.weather.rainChance >= 50 && pieces.some((piece) => piece.category === "footwear" && /suede|canvas/.test(piece.material))) problems.push("suede/canvas in rain");
  if (pieces.some((piece) => scenario.recentlyWorn.includes(piece.id))) problems.push("worn in the last 3 days");
  if (scenario.preferences.commute === "scooter" && pieces.some((piece) => /skirt|dress/i.test(piece.name) && /mini/i.test(piece.name))) problems.push("mini skirt on a scooter");
  if (look?.reason && !/[\u4e00-\u9fff]/.test(look.reason)) problems.push("reason not in Chinese");
  return problems;
}

const summary = MODELS.map((model) => {
  const rows = results.filter((row) => row.model === model.id);
  const looks = rows.flatMap((row) => (row.looks ?? []).map((look) => check(SCENARIOS.find((s) => s.id === row.scenario), look)));
  return {
    model: model.id,
    avgMs: Math.round(rows.reduce((sum, row) => sum + row.ms, 0) / rows.length),
    avgInput: Math.round(rows.reduce((sum, row) => sum + row.inputTokens, 0) / rows.length),
    avgOutput: Math.round(rows.reduce((sum, row) => sum + row.outputTokens, 0) / rows.length),
    avgTwd: rows.reduce((sum, row) => sum + row.twd, 0) / rows.length,
    totalTwd: rows.reduce((sum, row) => sum + row.twd, 0),
    unreadable: rows.filter((row) => !row.looks).length,
    looksBreakingRules: looks.filter((problems) => problems.length).length,
    looks: looks.length,
  };
});

// Blind page: per scenario the three answers in a shuffled order.
const key = {};
const escape = (value) => String(value).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const sections = SCENARIOS.map((scenario) => {
  const rows = results.filter((row) => row.scenario === scenario.id).sort(() => Math.random() - 0.5);
  key[scenario.id] = Object.fromEntries(rows.map((row, index) => ["ABC"[index], row.model]));
  const cells = rows.map((row, index) => `<div class="col"><h3>${"ABC"[index]}</h3>${(row.looks ?? []).map((look) => `<div class="look"><p>${(look.pieces ?? []).map((id) => escape(byId.get(id)?.name ?? id)).join(" · ")}</p><small>${escape(look.reason ?? "")}</small></div>`).join("") || `<pre>${escape(row.text)}</pre>`}</div>`).join("");
  const w = scenario.weather;
  const p = scenario.preferences;
  return `<section><h2>${scenario.id} · ${w.minC}-${w.maxC}°C · rain ${w.rainChance}% · ${scenario.occasion} · ${[p.sensitivity, p.commute, p.layering, p.rotation, ...p.styles].filter(Boolean).join(" / ")}${p.notes ? ` · 「${escape(p.notes)}」` : ""}</h2><div class="cols">${cells}</div></section>`;
}).join("");
writeFileSync(join(out, "blind.html"), `<!doctype html><meta charset="utf-8"><title>Weather outfit, blind</title><style>body{font:14px/1.5 -apple-system,sans-serif;margin:24px;background:#f1efe9}section{margin:0 0 28px}.cols{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.col{background:#fff;border-radius:12px;padding:12px}.look{margin:0 0 10px}.look p{margin:0;font-weight:600}.look small{color:#666}</style><h1>三種模型盲測：每組 A/B/C 隨機排列</h1>${sections}`);
writeFileSync(join(out, "key.json"), JSON.stringify(key, null, 2));
writeFileSync(join(out, "results.json"), JSON.stringify({ summary, results }, null, 2));
console.table(summary.map(({ model, avgMs, avgInput, avgOutput, avgTwd, totalTwd, unreadable, looksBreakingRules, looks }) => ({ model, avgMs, avgInput, avgOutput, avgTwd: avgTwd.toFixed(2), totalTwd: totalTwd.toFixed(1), unreadable, breaking: `${looksBreakingRules}/${looks}` })));
