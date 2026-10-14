import { loadFont } from "@remotion/google-fonts/Geist";

// Mirrors src/app/globals.css in the site so the film and the page share one palette.
export const color = {
  canvas: "#f1efe9",
  ink: "#0b0b0b",
  muted: "#66625b",
  line: "#cbc5bb",
  accent: "#c9ff32",
} as const;

export const { fontFamily } = loadFont("normal", {
  weights: ["400", "500", "600"],
  subsets: ["latin"],
});

// Site label style (uppercase, 560 weight, +0.1em tracking), scaled for 1920px video.
export const label = {
  fontFamily,
  fontSize: 22,
  fontWeight: 560,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
} as const;

// Site headline style (480–520 weight, −0.07em tracking, 0.84 line height).
export const headline = {
  fontFamily,
  fontWeight: 500,
  letterSpacing: "-0.07em",
  lineHeight: 0.84,
} as const;

// Ten archive pieces in the order they appear in the site's mock repository.
export const garments = [
  "black-wool-coat",
  "slate-blazer",
  "white-poplin-shirt",
  "acid-rib-knit",
  "graphite-trousers",
  "ink-denim",
  "column-dress",
  "square-toe-boots",
  "mesh-trainers",
  "structural-tote",
] as const;

// The "Evening Column" outfit featured on the landing page.
export const outfit = [
  { id: "column-dress", name: "Column Dress", category: "Dresses" },
  { id: "square-toe-boots", name: "Square-Toe Boots", category: "Footwear" },
  { id: "structural-tote", name: "Structural Tote", category: "Accessories" },
] as const;

// Grid geometry: 5 × 2 portrait tiles inside the 1920 × 1080 safe area.
export const grid = {
  left: 120,
  top: 168,
  columns: 5,
  gap: 24,
  tileWidth: 317,
  tileHeight: 396,
} as const;
