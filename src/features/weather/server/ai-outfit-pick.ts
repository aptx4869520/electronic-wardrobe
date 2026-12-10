import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { OutfitPreferences } from "@/features/preferences/outfit-preferences";
import type { Occasion } from "@/features/weather/outfit-pick";
import { dressingDay, type PickDay } from "@/features/weather/pick-day";

// The AI weather pick (ADR 0103): Claude Haiku 5.5 picks three looks from the member's own closet for
// the day's weather, their preferences and the occasion, with a one-line reason in the page's language.
// Prompt v2 from tools/eval/weather-outfit-eval.mjs (blind eval 2026-11-23). The answer comes as
// structured output and every look is checked here again: only the member's own pieces, a whole look,
// nothing worn in the last three days. Looks that fail are dropped, never repaired.

export const AI_PICK_MODEL = "claude-haiku-5-5";

export interface AiPiece {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly subcategory: string | null;
  readonly color: string | null;
  readonly material: string | null;
  readonly season: string | null;
  readonly styles: readonly string[];
}

export interface AiPickInput {
  readonly pieces: readonly AiPiece[];
  readonly day: PickDay;
  readonly preferences: OutfitPreferences;
  readonly occasion: Occasion;
  readonly recentlyWorn: readonly string[];
  readonly language: "zh-TW" | "en";
}

export interface AiLook {
  readonly pieceIds: readonly string[];
  readonly reason: string;
}

// A closet larger than this is cut to the pieces most likely to suit, so the request stays small.
const MAX_PIECES = 160;

const SYSTEM = `You pick outfits for today from the member's own wardrobe for a wardrobe app in Taiwan.
The weather's minC and maxC are the day's low and high as they feel; swingC is the air's own range; wet says whether to dress for rain.
Rules, all of them:
1. A complete look: a top and bottoms, or a dress; plus shoes when the wardrobe has any. Outerwear is required when the low is below 17°C and the wardrobe has some. A bag or an accessory is optional.
2. Layers by temperature: low below 12°C a warm coat; 12-17°C a jacket; 17-22°C a light layer; 22°C and up short sleeves; 30°C and up light and airy. A swingC of 8 or more needs a layer that comes off; name it.
3. When wet is true: no suede or canvas shoes; prefer outerwear.
4. Never a piece worn in the last 3 days.
5. At most three colour families in one look; one statement piece at most.
6. The member's preferences: sensitivity "cold" dresses as if 3°C colder, "warm" as if 3°C warmer. Commute "scooter": no mini skirts, prefer trousers and a wind-proof layer; "walk" or "transit": comfortable shoes, no heels. Layering "layers" prefers two light layers to one heavy piece; "single" the opposite. Lean to the styles they like. Rotation "rotate" favours pieces not worn lately; "favourites" may repeat loved ones. Respect their notes.
7. The occasion: work leans formal or smart casual; date a little dressier; active sporty and easy to move in; everyday any.
8. Three looks that differ in their main pieces. Use only ids from the wardrobe.
Each reason is one sentence of at most 40 characters telling the member why the look suits today.`;

const LOOKS = z.object({
  looks: z.array(z.object({ pieces: z.array(z.string()), reason: z.string() })),
});

// Pieces worth sending: none worn in the last three days, then the rest in their closet order.
function piecesFor(input: AiPickInput): readonly AiPiece[] {
  const recent = new Set(input.recentlyWorn);
  const fresh = input.pieces.filter((piece) => !recent.has(piece.id));
  return fresh.slice(0, MAX_PIECES);
}

// Whether a look is whole and the member's own, as the free pick's rules would have it.
export function keepLook(look: { readonly pieces: readonly string[] }, input: AiPickInput): readonly string[] | null {
  const byId = new Map(input.pieces.map((piece) => [piece.id, piece]));
  const recent = new Set(input.recentlyWorn);
  const ids = [...new Set(look.pieces)];
  if (!ids.length || ids.some((id) => !byId.has(id) || recent.has(id))) return null;
  const kinds = new Set(ids.map((id) => byId.get(id)?.category));
  if (!(kinds.has("dresses") || (kinds.has("tops") && kinds.has("bottoms")))) return null;
  const closetHasShoes = input.pieces.some((piece) => piece.category === "footwear" && !recent.has(piece.id));
  if (closetHasShoes && !kinds.has("footwear")) return null;
  return ids;
}

export async function askForLooks(input: AiPickInput, client: Anthropic = new Anthropic()): Promise<readonly AiLook[]> {
  const pieces = piecesFor(input);
  const response = await client.messages.parse({
    model: AI_PICK_MODEL,
    max_tokens: 8000,
    system: SYSTEM,
    messages: [{
      role: "user",
      content: JSON.stringify({
        language: input.language === "zh-TW" ? "Write each reason in Traditional Chinese." : "Write each reason in English.",
        weather: dressingDay(input.day),
        occasion: input.occasion,
        preferences: input.preferences,
        recentlyWorn: input.recentlyWorn,
        wardrobe: pieces,
      }),
    }],
    output_config: { effort: "medium", format: zodOutputFormat(LOOKS) },
  });
  const parsed = response.parsed_output;
  if (!parsed) return [];
  const seen = new Set<string>();
  return parsed.looks.flatMap((look) => {
    const ids = keepLook(look, input);
    const key = ids ? [...ids].sort().join() : "";
    if (!ids || seen.has(key)) return [];
    seen.add(key);
    return [{ pieceIds: ids, reason: look.reason.trim().slice(0, 80) }];
  }).slice(0, 3);
}
