import { describe, expect, it } from "vitest";
import { cleanOutfitPreferences, MAX_NOTES, NO_PREFERENCES } from "@/features/preferences/outfit-preferences";

describe("outfit preferences from the page", () => {
  it("keeps known answers", () => {
    expect(cleanOutfitPreferences({ sensitivity: "cold", commute: "scooter", layering: "layers", styles: ["minimal", "street"], rotation: "rotate", notes: " 不穿高跟鞋 " }))
      .toEqual({ sensitivity: "cold", commute: "scooter", layering: "layers", styles: ["minimal", "street"], rotation: "rotate", notes: "不穿高跟鞋" });
  });

  it("drops unknown choices, repeated or unknown styles, and empty notes", () => {
    expect(cleanOutfitPreferences({ sensitivity: "freezing", commute: 3, styles: ["minimal", "minimal", "goth"], notes: "   " }))
      .toEqual({ ...NO_PREFERENCES, styles: ["minimal"] });
    expect(cleanOutfitPreferences(null)).toEqual(NO_PREFERENCES);
  });

  it("keeps notes to their limit", () => {
    expect(cleanOutfitPreferences({ notes: "字".repeat(MAX_NOTES + 20) }).notes).toHaveLength(MAX_NOTES);
  });
});
