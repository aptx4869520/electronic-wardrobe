import type { GarmentFilter } from "@/features/garments/filter";

// A small line picture for each kind of piece (owner, 2026-11-23), before its name in the closet's rail.
const PROPS = {
  viewBox: "0 0 16 16", width: 16, height: 16, fill: "none", stroke: "currentColor",
  strokeWidth: 1.3, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true,
};

const PATHS: Readonly<Record<GarmentFilter, string>> = {
  all: "M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z",
  // A belted trench, with sleeves and a V neck (owner chose D of docs/proposals/outerwear-icon-sample.html).
  outerwear: "M5.5 2.5 2.5 4.2v7.3h2M10.5 2.5l3 1.7v7.3h-2M4.5 6v7.5h7V6M5.5 2.5 8 7l2.5-4.5M8 7v6.5M4.5 9.5h7",
  tops: "M5.5 2.5L2.5 4.5l1.5 2.5 1.5-.8v7.3h5V6.2l1.5.8 1.5-2.5-3-2c-.4 1-1.3 1.6-2.5 1.6S5.9 3.5 5.5 2.5z",
  bottoms: "M4.5 2.5h7l1 11h-3L8 7l-1.5 6.5h-3zM4.5 4.5h7",
  dresses: "M6 2.5h4l-.5 3 3 8h-9l3-8zM6.5 5.5h3",
  footwear: "M2.5 6v5.5h11v-1.6c0-1-.7-1.7-1.6-1.9L8 7l-1-1.5H4.5L4 6z",
  bags: "M3 6h10l-.8 7.5H3.8zM5.5 6V4.5a2.5 2.5 0 0 1 5 0V6",
  accessories: "M8 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM8 6.2V8l1.2 1M6.5 4.8L7 2.5h2l.5 2.3M6.5 11.2l.5 2.3h2l.5-2.3",
};

export function CategoryIcon({ filter }: { readonly filter: GarmentFilter }) {
  return <svg {...PROPS}><path d={PATHS[filter]} /></svg>;
}
