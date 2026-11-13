import { describe, expect, it } from "vitest";
import { cleanShapeNote, SHAPE_NOTE_MAX_LENGTH } from "@/features/media/shape-note";
import { packshotPrompt } from "@/lib/server/media/fashn-packshot-remover";

describe("shape note (ADR 0075)", () => {
  it("keeps one plain line within the limit, or nothing", () => {
    expect(cleanShapeNote("  Long panel\n hangs\tbelow one side  ")).toBe("Long panel hangs below one side");
    expect(cleanShapeNote("x".repeat(SHAPE_NOTE_MAX_LENGTH + 50))).toHaveLength(SHAPE_NOTE_MAX_LENGTH);
    expect(cleanShapeNote("   ")).toBeNull();
    expect(cleanShapeNote(42)).toBeNull();
  });

  it("adds the note to the packshot's instructions as a sentence", () => {
    expect(packshotPrompt("front")).not.toContain("Shape note");
    const prompt = packshotPrompt("back", "Asymmetric coat with a long panel");
    expect(prompt).toContain("Keep the BACK view");
    expect(prompt).toContain("Shape note from the owner, which must be kept: Asymmetric coat with a long panel. Every part");
  });
});
