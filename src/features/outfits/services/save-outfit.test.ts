import { describe, expect, it } from "vitest";
import type { Garment } from "@/features/garments/types";
import { OutfitValidationError, validateLookDraft } from "@/features/outfits/services/save-outfit";

const garments: Pick<Garment, "id" | "category">[] = [
  { id: "top", category: "tops" },
  { id: "dress", category: "dresses" },
  { id: "trousers", category: "bottoms" },
  { id: "coat", category: "outerwear" },
  { id: "jacket", category: "outerwear" },
];

function expectRejected(draft: { name: string; garmentIds: string[] }, message: RegExp) {
  expect(() => validateLookDraft(draft, garments)).toThrow(OutfitValidationError);
  expect(() => validateLookDraft(draft, garments)).toThrow(message);
}

describe("validateLookDraft", () => {
  it("trims the name and keeps the piece order", () => {
    expect(validateLookDraft({ name: "  Office  ", garmentIds: ["coat", "top", "trousers"] }, garments))
      .toEqual({ name: "Office", garmentIds: ["coat", "top", "trousers"] });
  });

  it("rejects empty and over-long names, counting characters rather than UTF-16 units", () => {
    expectRejected({ name: "   ", garmentIds: ["top"] }, /Enter a name/);
    expectRejected({ name: "a".repeat(49), garmentIds: ["top"] }, /within 48/);
    expect(validateLookDraft({ name: "👗".repeat(48), garmentIds: ["top"] }, garments).name)
      .toHaveLength(96);
  });

  it("rejects empty, duplicate, unavailable, and conflicting selections", () => {
    expectRejected({ name: "Look", garmentIds: [] }, /at least one/);
    expectRejected({ name: "Look", garmentIds: ["top", "top"] }, /same piece twice/);
    expectRejected({ name: "Look", garmentIds: ["someone-elses"] }, /unavailable piece/);
    expectRejected({ name: "Look", garmentIds: ["coat", "jacket"] }, /conflicting/);
    expectRejected({ name: "Look", garmentIds: ["dress", "top"] }, /conflicting/);
  });

  it("caps a look at 20 pieces", () => {
    const many = Array.from({ length: 21 }, (_, index) => `piece-${index}`);
    expectRejected({ name: "Look", garmentIds: many }, /up to 20/);
  });
});
