import { colorFamily, type ColorFamily } from "@/features/insights/wardrobe-stats";
import type { GarmentCategory } from "@/features/garments/types";

// What a weather outfit is based on (owner, 2026-11-23): how warm it is and how its colours go
// together, worked out here so it can be shown and checked, rather than left to a model's guess.
//
// Warmth is in clo, the standard unit of clothing insulation (1 clo keeps a person at rest
// comfortable at 21 °C indoors). A look's clo is the sum of its pieces' (ASHRAE 55 / the ASHRAE
// Handbook's method, as quoted by Wikipedia "Clothing insulation" and the Engineering ToolBox
// "Clo - Clothing and Thermal Insulation"; read 2026-11-23). Where the two tables differ, the value
// here sits between them. Scarves, hats and gloves are in neither table: their values are estimates.

export interface BasisPiece {
  readonly id: string;
  readonly name: string;
  readonly category: GarmentCategory;
  readonly subcategory?: string | null;
  readonly color?: string | null;
  readonly material?: string | null;
  // The member's own value, when they set one (a later step); otherwise estimated below.
  readonly clo?: number | null;
}

export type CloSource = "member" | "table" | "estimate";

const THICK = /\b(wool|merino|cashmere|alpaca|mohair|fleece|down|padded|quilted|flannel|corduroy|tweed|shearling|sherpa|knit|heavy|thick)\b/i;
const THIN = /\b(linen|silk|chiffon|satin|viscose|rayon|lyocell|tencel|seersucker|voile|mesh|light|thin|sheer)\b/i;
const thickness = (piece: BasisPiece): "thick" | "thin" | "plain" => {
  const text = `${piece.name} ${piece.material ?? ""}`;
  return THICK.test(text) ? "thick" : THIN.test(text) ? "thin" : "plain";
};
const named = (piece: BasisPiece, words: RegExp) => words.test(piece.name);

// A piece's clo and where the number comes from.
export function garmentClo(piece: BasisPiece): { readonly clo: number; readonly source: CloSource } {
  if (piece.clo != null && Number.isFinite(piece.clo) && piece.clo >= 0) return { clo: piece.clo, source: "member" };
  const weight = thickness(piece);
  const table = (clo: number) => ({ clo, source: "table" as const });
  switch (piece.category) {
    case "tops": {
      if (named(piece, /\b(sweater|jumper|knit|cardigan|pullover)\b/i)) {
        const turtle = named(piece, /\bturtle|roll ?neck|mock ?neck/i);
        return table(weight === "thin" ? (turtle ? 0.26 : 0.23) : turtle ? 0.37 : 0.36);
      }
      if (named(piece, /\b(sweatshirt|hoodie|fleece)\b/i)) return table(0.34);
      if (named(piece, /\bturtle|roll ?neck|mock ?neck/i)) return table(weight === "thick" ? 0.37 : 0.3);
      if (piece.subcategory === "sleeveless" || named(piece, /\b(camisole|cami|tank|tube)\b/i)) return table(0.1);
      if (piece.subcategory === "long-sleeve") return table(weight === "thick" ? 0.34 : weight === "thin" ? 0.2 : 0.25);
      if (named(piece, /\b(tee|t-shirt|t shirt)\b/i)) return table(0.09);
      return table(piece.subcategory === "short-sleeve" ? 0.18 : 0.25);
    }
    case "outerwear": {
      if (named(piece, /\b(parka)\b/i)) return table(0.7);
      if (named(piece, /\b(puffer|down)\b/i)) return table(weight === "thin" || named(piece, /\blight\b/i) ? 0.45 : 0.55);
      if (named(piece, /\b(coat|overcoat|trench)\b/i)) return table(named(piece, /\btrench\b/i) ? 0.45 : weight === "thick" ? 0.6 : 0.5);
      if (piece.subcategory === "sleeveless" || named(piece, /\b(vest|gilet)\b/i)) return table(weight === "thick" ? 0.17 : 0.12);
      if (piece.subcategory === "blazer" || named(piece, /\b(blazer|suit jacket)\b/i)) return table(weight === "thick" ? 0.44 : 0.36);
      return table(weight === "thin" ? 0.25 : weight === "thick" ? 0.4 : 0.35);
    }
    case "bottoms": {
      if (piece.subcategory === "shorts" || named(piece, /\bshorts\b/i)) return table(0.08);
      if (piece.subcategory === "mini-skirt") return table(weight === "thick" ? 0.18 : 0.1);
      if (piece.subcategory === "midi-skirt" || named(piece, /\bskirt\b/i)) return table(weight === "thick" ? 0.24 : 0.16);
      if (piece.subcategory === "maxi-skirt") return table(weight === "thick" ? 0.27 : 0.18);
      if (named(piece, /\b(sweatpants|joggers)\b/i)) return table(0.28);
      return table(weight === "thick" || /\bdenim\b/i.test(`${piece.name} ${piece.material ?? ""}`) ? 0.25 : weight === "thin" ? 0.15 : 0.2);
    }
    case "dresses": {
      if (piece.subcategory === "long-sleeve") return table(weight === "thick" ? 0.47 : 0.33);
      if (piece.subcategory === "short-sleeve") return table(0.29);
      return table(weight === "thick" ? 0.27 : 0.23);
    }
    case "footwear":
      return table(/boot/i.test(`${piece.subcategory ?? ""} ${piece.name}`) ? 0.08 : /sandal|slide/i.test(`${piece.subcategory ?? ""} ${piece.name}`) ? 0.02 : 0.03);
    case "accessories":
      if (piece.subcategory === "scarf" || named(piece, /\bscarf\b/i)) return { clo: weight === "thin" ? 0.03 : 0.06, source: "estimate" };
      if (piece.subcategory === "gloves") return { clo: 0.03, source: "estimate" };
      if (piece.subcategory === "hat" && weight === "thick") return { clo: 0.03, source: "estimate" };
      return { clo: 0, source: "estimate" };
    default:
      return { clo: 0, source: "estimate" };
  }
}

// Underwear and socks under every look (briefs or bra and panties, socks: about 0.07 in both tables).
export const UNDERLAYER_CLO = 0.07;

export type Sensitivity = "cold" | "normal" | "warm";
// Feeling the cold needs about three degrees' worth more; feeling the heat, three less.
const SENSITIVITY_CLO: Readonly<Record<Sensitivity, number>> = { cold: 0.15, normal: 0, warm: -0.15 };

// The clo a look needs at an outdoor temperature, walking about. This line is our own, set from the
// tables' ensembles rather than taken from a standard: trousers and a short-sleeved shirt (0.57)
// at 24 °C, a suit's worth (about 1.0) at 16 °C, a coat over a sweater (about 1.45) at 8 °C. It is
// below 1 clo at 21 °C because walking outdoors warms a person more than sitting still indoors.
export function requiredClo(celsius: number, sensitivity: Sensitivity = "normal"): number {
  const value = 0.35 + 0.055 * (28 - celsius) + SENSITIVITY_CLO[sensitivity];
  return Math.round(Math.min(1.8, Math.max(0.3, value)) * 100) / 100;
}

export interface WarmthCheck {
  readonly total: number;
  // Each piece's share, for showing the sum.
  readonly pieces: readonly { readonly id: string; readonly name: string; readonly clo: number; readonly source: CloSource }[];
  readonly needAtLow: number;
  readonly needAtHigh: number;
  // The outerwear that comes off, and what is left without it.
  readonly removable: { readonly id: string; readonly clo: number; readonly withoutIt: number } | null;
  readonly swing: boolean;
  readonly verdict: "right" | "too-light" | "too-warm";
}

// How warm a look is against the day: warm enough at the low, and (on a day that swings 8 °C or more)
// not too warm at the high once its outer layer is off. `swingC` is the air's range when minC and maxC
// are how the day feels.
export function checkWarmth(pieces: readonly BasisPiece[], day: { readonly minC: number; readonly maxC: number; readonly swingC?: number }, sensitivity: Sensitivity = "normal"): WarmthCheck {
  const parts = pieces.map((piece) => ({ id: piece.id, name: piece.name, ...garmentClo(piece) }));
  const total = Math.round((UNDERLAYER_CLO + parts.reduce((sum, part) => sum + part.clo, 0)) * 100) / 100;
  const needAtLow = requiredClo(day.minC, sensitivity);
  const needAtHigh = requiredClo(day.maxC, sensitivity);
  const outer = parts.filter((part) => pieces.find((piece) => piece.id === part.id)?.category === "outerwear")
    .sort((a, b) => b.clo - a.clo)[0];
  const removable = outer ? { id: outer.id, clo: outer.clo, withoutIt: Math.round((total - outer.clo) * 100) / 100 } : null;
  const swing = (day.swingC ?? day.maxC - day.minC) >= 8;
  const TOLERANCE = 0.12;
  const coolest = removable ? removable.withoutIt : total;
  const verdict = total < needAtLow - TOLERANCE ? "too-light" : coolest > needAtHigh + 0.25 ? "too-warm" : "right";
  return { total, pieces: parts, needAtLow, needAtHigh, removable, swing, verdict };
}

// Colour: which way a look's colours go together. Black, white, grey and the browns (beige, camel,
// tan) are neutrals; the rest are colours.
export type ColorStrategy = "tonal" | "neutral" | "accent" | "contrast";
const NEUTRALS: ReadonlySet<ColorFamily> = new Set(["black", "white", "grey", "brown"]);

export interface ColorCheck {
  readonly families: readonly ColorFamily[];
  readonly colours: readonly ColorFamily[];
  readonly strategy: ColorStrategy;
  // At most three families in one look.
  readonly withinThree: boolean;
}

export function checkColors(pieces: readonly Pick<BasisPiece, "color">[]): ColorCheck {
  const families = [...new Set(pieces.filter((piece) => piece.color).map((piece) => colorFamily(piece.color ?? undefined)).filter((family) => family !== "other"))];
  const colours = families.filter((family) => !NEUTRALS.has(family));
  const strategy: ColorStrategy = families.length <= 1
    ? "tonal"
    : colours.length === 0 ? "neutral" : colours.length === 1 ? "accent" : "contrast";
  return { families, colours, strategy, withinThree: families.length <= 3 };
}
