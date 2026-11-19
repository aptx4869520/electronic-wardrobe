import { describe, expect, it } from "vitest";
import { describeGarment, isBackKey, lookKeyBody, planTryOn, type TryOnGarment } from "@/features/try-on/try-on-plan";

const garment = (id: string, category: TryOnGarment["category"], extra: Partial<TryOnGarment> = {}): TryOnGarment => ({
  id,
  category,
  name: id,
  color: null,
  material: null,
  imageKey: `k/${id}/display.webp`,
  ...extra,
});
const label = (step: { kind: string }) => ("garmentId" in step ? `${step.kind}:${step.garmentId}` : step.kind);

describe("try-on plan (all FASHN, ADR 0081)", () => {
  it("dresses in order with FASHN, outerwear as a garment, shoes on, cuts out last, and leaves out an accessory without a kind", () => {
    const plan = planTryOn([
      garment("coat", "outerwear"),
      garment("boots", "footwear"),
      garment("shirt", "tops"),
      garment("jeans", "bottoms"),
      garment("scarf", "accessories", { name: "Silk scarf" }),
    ]);
    expect(plan?.steps.map(label)).toEqual(["dress:jeans", "dress:shirt", "dress:coat", "layer:boots", "cutout"]);
    expect(plan?.steps[0]).toMatchObject({ region: "lower_body" });
    expect(plan?.steps[2]).toMatchObject({ region: "upper_body" });
    expect(plan?.steps[3]).toMatchObject({ wear: "footwear" });
    expect(plan?.key).toBe(
      "fashn1|studio-neutral-v15|bottoms:jeans@k/jeans/display.webp+tops:shirt@k/shirt/display.webp+outerwear:coat@k/coat/display.webp"
      + "+footwear:boots@k/boots/display.webp",
    );
  });

  it("names the mannequin in the key, so another body makes new pictures (ADR 0053)", () => {
    const look = [garment("shirt", "tops"), garment("jeans", "bottoms")];
    const ours = planTryOn(look);
    const other = planTryOn(look, "front", { id: "member-7" });
    expect(ours?.key.startsWith("fashn1|studio-neutral-v15|")).toBe(true);
    expect(other?.key).not.toBe(ours?.key);
    expect(lookKeyBody(other?.key ?? "")).toBe(lookKeyBody(ours?.key ?? ""));
  });

  it("changes the key when a garment's photo changes, and lets a dress replace top and bottoms", () => {
    const a = planTryOn([garment("shirt", "tops")]);
    const b = planTryOn([garment("shirt", "tops", { imageKey: "k/shirt/new/display.webp" })]);
    expect(a?.key).not.toBe(b?.key);
    const dress = planTryOn([garment("dress", "dresses"), garment("jeans", "bottoms")]);
    expect(dress?.steps[0]).toMatchObject({ kind: "layer", garmentId: "dress", wear: "dress" });
    expect(dress?.steps).toHaveLength(2);
    expect(dress?.key.startsWith("fashn1|studio-neutral-v15|dresses:dress@")).toBe(true);
    const back = planTryOn([garment("dress", "dresses")], "back");
    expect(back?.key.startsWith("back5|fashn1|")).toBe(true);
    expect(lookKeyBody(back?.key ?? "")).toBe(lookKeyBody(dress?.key ?? ""));
    expect(isBackKey(dress?.key ?? "")).toBe(false);
  });

  it("wears an accessory by its kind, then carries the bag, last and never on their own (ADR 0047)", () => {
    const plan = planTryOn([
      garment("tote", "bags"),
      garment("dress", "dresses"),
      garment("scarf", "accessories", { subcategory: "scarf" }),
      garment("boots", "footwear"),
    ]);
    expect(plan?.steps.map(label)).toEqual(["layer:dress", "layer:boots", "layer:scarf", "layer:tote", "cutout"]);
    expect(plan?.steps[2]).toMatchObject({ wear: "accessory", item: "scarf" });
    // A bag without a kind is carried like a tote.
    expect(plan?.steps[3]).toMatchObject({ wear: "bag", item: "tote" });
    // The kind is part of the key, so choosing another one makes a new picture.
    expect(plan?.key).toContain("accessories:scarf@k/scarf/display.webp#scarf");
    const backpack = planTryOn([garment("bag", "bags", { subcategory: "backpack" }), garment("dress", "dresses")]);
    expect(backpack?.key).not.toBe(planTryOn([garment("bag", "bags"), garment("dress", "dresses")])?.key);
    expect(planTryOn([garment("ring", "accessories", { subcategory: "other" }), garment("dress", "dresses")])?.steps).toHaveLength(2);
    expect(planTryOn([garment("bag", "bags"), garment("hat", "accessories", { subcategory: "hat" })])).toBeNull();
  });

  it("has nothing to dress without clothing or shoes", () => {
    expect(planTryOn([garment("bag", "accessories")])).toBeNull();
    expect(planTryOn([garment("boots", "footwear")])?.steps).toHaveLength(2);
    expect(planTryOn([])).toBeNull();
  });

  it("describes a garment from its colour, material and name", () => {
    expect(describeGarment({ name: "Wide jeans", color: "Indigo", material: " denim " })).toBe("Indigo denim Wide jeans");
    expect(describeGarment({ name: "Shirt", color: null, material: null })).toBe("Shirt");
  });

  it("turns the finished front around for the back view, keyed apart from the front (ADR 0041)", () => {
    const front = planTryOn([garment("jeans", "bottoms"), garment("shirt", "tops")]);
    const back = planTryOn([garment("jeans", "bottoms"), garment("shirt", "tops")], "back");
    expect(back?.key).toBe(`back5|${front?.key}`);
    expect(back?.steps).toEqual([{ kind: "turn" }, { kind: "cutout" }]);
  });

  describe("the free preview, laid on by code (ADR 0052, 0054)", () => {
    const trousers = garment("pair", "bottoms", { subcategory: "trousers", name: "Pleated trousers", measurements: { waist: 38, total: 100 } });
    const shirt = garment("shirt", "tops", { name: "Linen shirt", measurements: { shoulder: 45, length: 74, sleeve: 60 } });
    const vest = garment("vest", "outerwear", { subcategory: "sleeveless", name: "Waistcoat", measurements: { shoulder: 34, length: 56.5 } });

    it("lays the clothing on, bottom to top, its only step; shoes and bags are not laid", () => {
      const plan = planTryOn([vest, garment("boots", "footwear"), shirt, trousers, garment("tote", "bags")], "front", undefined, { preview: true });
      expect(plan?.steps).toEqual([{
        kind: "lay",
        pieces: [
          { garmentId: "pair", imageKey: "k/pair/display.webp", kind: "trousers", measurements: { waist: 38, total: 100 } },
          { garmentId: "shirt", imageKey: "k/shirt/display.webp", kind: "top", measurements: { shoulder: 45, length: 74, sleeve: 60 } },
          { garmentId: "vest", imageKey: "k/vest/display.webp", kind: "sleeveless", measurements: { shoulder: 34, length: 56.5 } },
        ],
      }]);
      // The picture of the same look is FASHN's, whatever the sizes.
      expect(planTryOn([shirt, trousers])?.steps.map(label)).toEqual(["dress:pair", "dress:shirt", "cutout"]);
    });

    it("is null when any clothing piece cannot be laid on", () => {
      const preview = (garments: readonly TryOnGarment[]) => planTryOn(garments, "front", undefined, { preview: true });
      // Only the shoulder; shorts; trousers with neither total nor rise + inseam; bottoms of no kind; a dress.
      expect(preview([{ ...shirt, measurements: { shoulder: 45 } }, trousers])).toBeNull();
      expect(preview([shirt, garment("shorts", "bottoms", { subcategory: "shorts", measurements: { waist: 38, total: 40 } })])).toBeNull();
      // A skirt is laid on too (2026-11-18), once it has its waist and length.
      expect(preview([shirt, garment("skirt", "bottoms", { subcategory: "midi-skirt", measurements: { waist: 38, total: 70 } })])?.steps[0])
        .toMatchObject({ kind: "lay", pieces: [{ garmentId: "skirt", kind: "skirt" }, { garmentId: "shirt", kind: "top" }] });
      expect(preview([shirt, garment("skirt", "bottoms", { subcategory: "midi-skirt", measurements: { waist: 38 } })])).toBeNull();
      expect(preview([shirt, { ...trousers, measurements: { waist: 38, rise: 30 } }])).toBeNull();
      expect(preview([shirt, { ...trousers, subcategory: null }])).toBeNull();
      expect(preview([garment("dress", "dresses"), shirt])).toBeNull();
    });
  });
});
