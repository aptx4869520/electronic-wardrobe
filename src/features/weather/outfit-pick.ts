import type { GarmentCategory, GarmentSeason, GarmentStyle } from "@/features/garments/types";
import type { PieceWear } from "@/features/garments/piece-wear";
import type { Commute, Layering, OutfitPreferences, Rotation, StyleTag } from "@/features/preferences/outfit-preferences";
import { checkColors, checkWarmth, garmentClo, type BasisPiece, type ColorCheck, type Sensitivity, type WarmthCheck } from "@/features/weather/outfit-basis";
import { dressingDay, type DressingDay, type PickDay } from "@/features/weather/pick-day";

// The free weather outfit (owner, 2026-11-23): three looks for today from the member's own closet,
// picked by rules a person can check rather than by a model. Warmth comes from outfit-basis (clo),
// colour from its colour check; the member's answers (how they feel the cold, how they get about,
// layers or not, styles, favourites or rotation) and the day's occasion move the score.
//
// Rules a look must keep: a top and bottoms or a dress; shoes (when the closet has any); outerwear when
// the low is under 17 °C (when the closet has any); no suede or canvas shoes on a wet day;
// nothing worn in the last three days; three colour families at most. When the closet cannot keep a
// rule, the look still comes, with the rule it breaks among its notes. The low is the colder of the air
// and how it feels, the high the warmer (pick-day, ADR 0112).

export const OCCASIONS = ["everyday", "work", "date", "active"] as const;
export type Occasion = (typeof OCCASIONS)[number];

// Which styles suit an occasion; a piece with none of its styles is neutral, not wrong.
const OCCASION_STYLES: Readonly<Record<Occasion, readonly StyleTag[]>> = {
  everyday: ["casual", "minimal", "street"],
  work: ["formal", "minimal"],
  date: ["romantic", "minimal", "vintage", "avant-garde"],
  active: ["sporty", "casual"],
};

export interface PickPiece extends BasisPiece {
  readonly styles?: readonly GarmentStyle[];
  readonly season?: GarmentSeason;
}

export interface PickInput {
  readonly pieces: readonly PickPiece[];
  readonly day: PickDay;
  readonly preferences: Pick<OutfitPreferences, "sensitivity" | "commute" | "layering" | "styles" | "rotation">;
  readonly occasion: Occasion;
  // Pieces worn in the last three days (kept out).
  readonly recentlyWorn?: ReadonlySet<string>;
  // How often and when each piece was worn, for favourites or rotation.
  readonly wear?: ReadonlyMap<string, PieceWear>;
  // Today, YYYY-MM-DD, for how long ago a piece was worn.
  readonly today?: string;
  // Looks to leave out ("another three"): their piece ids joined by ",", in any order.
  readonly skip?: readonly string[];
  readonly count?: number;
  // Breaks ties so equal looks differ from day to day but stay the same within one (default: today).
  readonly seed?: string;
}

// The input as the rules read it, its day as it is dressed for.
type RulesInput = Omit<PickInput, "day"> & { readonly day: DressingDay };

// Why a look was picked or what it could not keep, as codes; the page puts them into words.
export type PickNote =
  | { readonly kind: "warm-enough" }
  | { readonly kind: "layer-off"; readonly pieceId: string }
  | { readonly kind: "too-light" }
  | { readonly kind: "too-warm" }
  | { readonly kind: "rain-shoes"; readonly pieceId: string }
  | { readonly kind: "rain-risk"; readonly pieceId: string }
  | { readonly kind: "occasion" }
  | { readonly kind: "your-styles" }
  | { readonly kind: "colours"; readonly strategy: ColorCheck["strategy"] }
  | { readonly kind: "no-shoes" }
  | { readonly kind: "no-outerwear" }
  | { readonly kind: "worn-recently"; readonly pieceId: string }
  | { readonly kind: "too-many-colours" };

export interface PickedLook {
  readonly pieceIds: readonly string[];
  readonly warmth: WarmthCheck;
  readonly colours: ColorCheck;
  readonly notes: readonly PickNote[];
  readonly score: number;
}

export type PickResult =
  | { readonly status: "ready"; readonly looks: readonly PickedLook[] }
  // The closet has no top and bottoms and no dress to start a look from.
  | { readonly status: "not-enough" };

const NEEDS_OUTERWEAR_BELOW = 17;
const PER_CATEGORY = 8;
const BEHIND_BEST = 8;

const has = (piece: PickPiece, words: RegExp) => words.test(`${piece.name} ${piece.subcategory ?? ""} ${piece.material ?? ""}`);
const isSuedeOrCanvas = (piece: PickPiece) => piece.category === "footwear" && has(piece, /\b(suede|canvas)\b/i);
const isRainShoe = (piece: PickPiece) => piece.category === "footwear" && has(piece, /\b(rain|rubber|wellington|gore-?tex|waterproof)\b/i);
const isOpenShoe = (piece: PickPiece) => piece.category === "footwear" && has(piece, /\b(sandals?|slides?|mules?)\b/i);
const isHeel = (piece: PickPiece) => piece.category === "footwear" && has(piece, /\b(heels?|stiletto|pumps?)\b/i);
const isWalkingShoe = (piece: PickPiece) => piece.category === "footwear" && has(piece, /\b(sneakers?|trainers?|loafers?|boots?)\b/i);
const isShortSkirt = (piece: PickPiece) => piece.subcategory === "mini-skirt" || (piece.category === "bottoms" && has(piece, /\bmini\b/i));
const isDressOrSkirt = (piece: PickPiece) => piece.category === "dresses" || (piece.category === "bottoms" && /skirt/.test(piece.subcategory ?? piece.name.toLowerCase()));

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

// A piece's own score, before it meets the others: the day's season, the occasion, the member's
// styles, favourites or rotation, rain and getting about.
function pieceScore(piece: PickPiece, input: RulesInput, occasionStyles: ReadonlySet<string>, liked: ReadonlySet<string>): number {
  const { day, preferences } = input;
  let score = 0;
  const styles = piece.styles ?? [];
  if (styles.some((style) => occasionStyles.has(style))) score += 2;
  if (styles.some((style) => liked.has(style))) score += 1.5;

  score += dayFit(piece, day);
  if (piece.season === "summer" && day.maxC < 20) score -= 3;
  if (piece.season === "winter" && day.minC > 22) score -= 3;
  if ((piece.season === "summer" && day.minC >= 24) || (piece.season === "winter" && day.maxC <= 15)) score += 1;

  const { wet } = day;
  if (wet && isRainShoe(piece)) score += 2.5;
  if (wet && isOpenShoe(piece)) score -= 2;
  if (!wet && isRainShoe(piece)) score -= 2;

  score += commuteScore(piece, preferences.commute, day);
  score += rotationScore(piece, preferences.rotation, input);
  return score;
}

// Whether a piece belongs to the day at all, whatever the look's total: no wool knit or boots in the
// heat, no shorts, sleeveless tops or sandals in the cold, no heavy coat on a mild day.
function dayFit(piece: PickPiece, day: DressingDay): number {
  const clo = garmentClo(piece).clo;
  let fit = 0;
  if (day.maxC >= 28) {
    if (piece.category !== "footwear" && piece.category !== "accessories" && has(piece, /\b(wool|merino|cashmere|knit|fleece|down|padded|corduroy|tweed)\b/i)) fit -= 3;
    if (piece.category === "footwear" && has(piece, /\bboots?\b/i)) fit -= 2;
    if ((piece.category === "tops" || piece.category === "dresses") && clo <= 0.2) fit += 1;
  }
  if (day.minC < 20) {
    if (piece.subcategory === "shorts" || /\bshorts\b/i.test(piece.name)) fit -= day.minC < 16 ? 4 : 2.5;
    if (piece.category === "tops" && (piece.subcategory === "sleeveless" || /\b(camisole|cami|tank)\b/i.test(piece.name))) fit -= 2;
    if (isOpenShoe(piece)) fit -= 2.5;
    if (has(piece, /\blinen\b/i) && day.maxC < 22) fit -= 1;
  }
  if (piece.category === "outerwear" && clo >= 0.5 && day.minC >= 15) fit -= 2.5;
  // Warm all day: a layer would only be carried.
  if (piece.category === "outerwear" && day.minC >= 24) fit -= 3;
  return fit;
}

// A small, steady number from text (FNV-1a), for breaking ties.
function tieBreak(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

function commuteScore(piece: PickPiece, commute: Commute | null, day: DressingDay): number {
  if (!commute) return 0;
  if (commute === "scooter") {
    if (isShortSkirt(piece)) return -2.5;
    if (isDressOrSkirt(piece)) return -1;
    if (piece.category === "outerwear" && day.minC < 22) return 0.5;
  }
  if (commute === "walk" || commute === "transit") {
    if (isWalkingShoe(piece)) return commute === "walk" ? 1.5 : 0.75;
    if (isHeel(piece)) return commute === "walk" ? -2 : -1;
  }
  return 0;
}

function rotationScore(piece: PickPiece, rotation: Rotation | null, input: RulesInput): number {
  if (!rotation || !input.wear) return 0;
  const wear = input.wear.get(piece.id);
  if (rotation === "favourites") return Math.min(2, (wear?.wears ?? 0) * 0.25);
  // Rotation: a piece not worn for a while (or never) comes forward.
  if (!wear?.lastWorn || !input.today) return 1.5;
  return Math.min(1.5, daysBetween(wear.lastWorn, input.today) / 14);
}

// The best few of a category by their own score, so the combinations stay small on a big closet.
function shortlist(pieces: readonly PickPiece[], category: GarmentCategory, scored: ReadonlyMap<string, number>, seed = ""): PickPiece[] {
  return pieces.filter((piece) => piece.category === category)
    .sort((a, b) => (scored.get(b.id) ?? 0) - (scored.get(a.id) ?? 0) || tieBreak(`${seed}|${a.id}`) - tieBreak(`${seed}|${b.id}`))
    .slice(0, PER_CATEGORY);
}

const lookKey = (ids: readonly string[]) => [...ids].sort().join(",");

export function pickOutfits(asked: PickInput): PickResult {
  const input: RulesInput = { ...asked, day: dressingDay(asked.day) };
  const { day, preferences } = input;
  const sensitivity: Sensitivity = preferences.sensitivity ?? "normal";
  const layering: Layering | null = preferences.layering;
  const recently = input.recentlyWorn ?? new Set<string>();
  const occasionStyles = new Set<string>(OCCASION_STYLES[input.occasion]);
  const liked = new Set<string>(preferences.styles);
  const skip = new Set((input.skip ?? []).map((key) => lookKey(key.split(","))));
  const count = input.count ?? 3;

  // Pieces worn lately are left out while the closet has others of their kind.
  const usable = (category: GarmentCategory) => {
    const all = input.pieces.filter((piece) => piece.category === category);
    const fresh = all.filter((piece) => !recently.has(piece.id));
    return fresh.length ? fresh : all;
  };
  const pool = (["tops", "bottoms", "dresses", "outerwear", "footwear", "accessories"] as const).flatMap(usable);
  const scored = new Map(pool.map((piece) => [piece.id, pieceScore(piece, input, occasionStyles, liked)]));

  const tops = shortlist(pool, "tops", scored, input.seed ?? input.today);
  const bottoms = shortlist(pool, "bottoms", scored, input.seed ?? input.today);
  const dresses = shortlist(pool, "dresses", scored, input.seed ?? input.today);
  const outers = shortlist(pool, "outerwear", scored, input.seed ?? input.today);
  const { wet } = day;
  const dryShoes = shortlist(pool, "footwear", scored).filter((shoe) => !(wet && isSuedeOrCanvas(shoe)));
  const shoes = dryShoes.length ? dryShoes : shortlist(pool, "footwear", scored);
  const scarf = day.minC < 12
    ? shortlist(pool, "accessories", scored).find((piece) => piece.subcategory === "scarf" || /\bscarf\b/i.test(piece.name))
    : undefined;

  const bases: PickPiece[][] = [
    ...dresses.map((dress) => [dress]),
    ...tops.flatMap((top) => bottoms.map((bottom) => [top, bottom])),
  ];
  if (!bases.length) return { status: "not-enough" };

  const needsOuter = day.minC < NEEDS_OUTERWEAR_BELOW && outers.length > 0;
  const outerChoices: (PickPiece | null)[] = needsOuter ? outers : [null, ...outers];
  const shoeChoices: (PickPiece | null)[] = shoes.length ? shoes : [null];

  const candidates: PickedLook[] = [];
  for (const base of bases) {
    for (const outer of outerChoices) {
      for (const shoe of shoeChoices) {
        const pieces = [...base, ...(outer ? [outer] : []), ...(shoe ? [shoe] : []), ...(scarf ? [scarf] : [])];
        candidates.push(judge(pieces, input, sensitivity, layering, scored, occasionStyles, liked, recently));
      }
    }
  }
  const seed = input.seed ?? input.today ?? "";
  const jitter = new Map(candidates.map((look) => [look, tieBreak(`${seed}|${lookKey(look.pieceIds)}`) * 0.5]));
  candidates.sort((a, b) => (b.score + jitter.get(b)!) - (a.score + jitter.get(a)!));

  // Three looks that differ: each new one changes at least two of its main pieces (top, bottoms or
  // dress, outerwear) from every look already chosen; with too few pieces, one change is enough.
  // A look far behind the day's best is not offered just to make three: a small closet shows fewer,
  // and "three more" ends when the good ones are seen (the best counts even when skipped).
  const floor = (candidates[0]?.score ?? 0) - BEHIND_BEST;
  const offered = candidates.filter((look) => look.score >= floor && !skip.has(lookKey(look.pieceIds)));
  const chosen: PickedLook[] = [];
  for (const needed of [2, 1, 0]) {
    for (const look of offered) {
      if (chosen.length >= count) break;
      if (chosen.includes(look)) continue;
      if (chosen.every((other) => mainDifference(look, other, input.pieces) >= needed)) chosen.push(look);
    }
  }
  return { status: "ready", looks: chosen };
}

function mainDifference(a: PickedLook, b: PickedLook, pieces: readonly PickPiece[]): number {
  const main = (look: PickedLook) => new Set(look.pieceIds.filter((id) => {
    const category = pieces.find((piece) => piece.id === id)?.category;
    return category === "tops" || category === "bottoms" || category === "dresses" || category === "outerwear";
  }));
  const left = main(a);
  const right = main(b);
  const union = new Set([...left, ...right]);
  return [...union].filter((id) => !(left.has(id) && right.has(id))).length / 2;
}

function judge(
  pieces: readonly PickPiece[],
  input: RulesInput,
  sensitivity: Sensitivity,
  layering: Layering | null,
  scored: ReadonlyMap<string, number>,
  occasionStyles: ReadonlySet<string>,
  liked: ReadonlySet<string>,
  recently: ReadonlySet<string>,
): PickedLook {
  const { day } = input;
  const warmth = checkWarmth(pieces, day, sensitivity);
  const colours = checkColors(pieces);
  const notes: PickNote[] = [];
  let score = pieces.reduce((sum, piece) => sum + (scored.get(piece.id) ?? 0), 0);

  // Warmth: close to what the low needs, not much over what the high allows.
  const gap = warmth.total - warmth.needAtLow;
  const overAllowed = warmth.removable ? 0.25 : day.maxC >= 26 ? 0.08 : 0.15;
  score -= gap < 0 ? Math.abs(gap) * 14 : Math.max(0, gap - overAllowed) * (day.maxC >= 26 ? 14 : 6);
  if (warmth.verdict === "too-light") notes.push({ kind: "too-light" });
  else if (warmth.verdict === "too-warm") { notes.push({ kind: "too-warm" }); score -= 4; }
  else notes.push({ kind: "warm-enough" });

  const outer = pieces.find((piece) => piece.category === "outerwear");
  if (warmth.swing && warmth.removable && layering !== "single") {
    score += 1.5;
    notes.push({ kind: "layer-off", pieceId: warmth.removable.id });
  }
  if (layering === "single" && outer && day.minC >= NEEDS_OUTERWEAR_BELOW) score -= 2;
  if (layering === "layers" && outer) score += 0.5;
  if (day.minC < NEEDS_OUTERWEAR_BELOW && !outer) notes.push({ kind: "no-outerwear" });

  const shoe = pieces.find((piece) => piece.category === "footwear");
  if (!shoe) notes.push({ kind: "no-shoes" });
  const { wet } = day;
  if (wet && shoe && isRainShoe(shoe)) notes.push({ kind: "rain-shoes", pieceId: shoe.id });
  if (wet && shoe && isSuedeOrCanvas(shoe)) { notes.push({ kind: "rain-risk", pieceId: shoe.id }); score -= 6; }

  // Colour: three families at most; a calm look (one colour or neutrals with one accent) scores a little.
  if (!colours.withinThree) { notes.push({ kind: "too-many-colours" }); score -= 8; }
  else {
    if (colours.strategy === "neutral" || colours.strategy === "accent" || colours.strategy === "tonal") score += 1;
    if (colours.families.length >= 2) notes.push({ kind: "colours", strategy: colours.strategy });
  }

  if (pieces.some((piece) => (piece.styles ?? []).some((style) => occasionStyles.has(style)))) notes.push({ kind: "occasion" });
  if (liked.size && pieces.some((piece) => (piece.styles ?? []).some((style) => liked.has(style)))) notes.push({ kind: "your-styles" });
  for (const piece of pieces) {
    if (recently.has(piece.id)) { notes.push({ kind: "worn-recently", pieceId: piece.id }); score -= 5; }
  }

  return { pieceIds: pieces.map((piece) => piece.id), warmth, colours, notes, score: Math.round(score * 100) / 100 };
}
