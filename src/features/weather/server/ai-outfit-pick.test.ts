import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { keepLook } = await import("@/features/weather/server/ai-outfit-pick");
import type { AiPickInput } from "@/features/weather/server/ai-outfit-pick";
import { NO_PREFERENCES } from "@/features/preferences/outfit-preferences";

const piece = (id: string, category: string) => ({ id, name: id, category, subcategory: null, color: null, material: null, season: null, styles: [] });

const input = (extra: Partial<AiPickInput> = {}): AiPickInput => ({
  pieces: [piece("shirt", "tops"), piece("jeans", "bottoms"), piece("dress", "dresses"), piece("boots", "footwear"), piece("coat", "outerwear")],
  day: { minC: 18, maxC: 24, rainChance: 10 },
  preferences: NO_PREFERENCES,
  occasion: "everyday",
  recentlyWorn: [],
  language: "zh-TW",
  ...extra,
});

describe("what the AI pick keeps (ADR 0103)", () => {
  it("keeps a whole look of the member's own pieces", () => {
    expect(keepLook({ pieces: ["shirt", "jeans", "boots"] }, input())).toEqual(["shirt", "jeans", "boots"]);
    expect(keepLook({ pieces: ["dress", "boots", "coat"] }, input())).toEqual(["dress", "boots", "coat"]);
  });

  it("drops a look with a piece not in the closet, worn lately, or missing its base or shoes", () => {
    expect(keepLook({ pieces: ["shirt", "jeans", "made-up"] }, input())).toBeNull();
    expect(keepLook({ pieces: ["shirt", "jeans", "boots"] }, input({ recentlyWorn: ["jeans"] }))).toBeNull();
    expect(keepLook({ pieces: ["shirt", "boots"] }, input())).toBeNull();
    expect(keepLook({ pieces: ["shirt", "jeans"] }, input())).toBeNull();
  });

  it("does not ask for shoes from a closet without any", () => {
    const noShoes = input({ pieces: [piece("shirt", "tops"), piece("jeans", "bottoms")] });
    expect(keepLook({ pieces: ["shirt", "jeans"] }, noShoes)).toEqual(["shirt", "jeans"]);
  });
});
