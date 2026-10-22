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

describe("try-on plan", () => {
  it("dresses in order, layers outerwear, puts shoes on, cuts out last, and leaves out an accessory without a kind", () => {
    const plan = planTryOn([
      garment("coat", "outerwear"),
      garment("boots", "footwear"),
      garment("shirt", "tops"),
      garment("jeans", "bottoms"),
      garment("scarf", "accessories", { name: "Silk scarf" }),
    ]);
    expect(plan?.steps.map((step) => ("garmentId" in step ? `${step.kind}:${step.garmentId}` : step.kind)))
      .toEqual(["dress:jeans", "dress:shirt", "layer:coat", "layer:boots", "cutout"]);
    expect(plan?.steps[0]).toMatchObject({ region: "lower_body" });
    expect(plan?.steps[2]).toMatchObject({ wear: "outerwear" });
    expect(plan?.steps[3]).toMatchObject({ wear: "footwear" });
    expect(plan?.key).toBe(
      "bottoms:jeans@k/jeans/display.webp+tops:shirt@k/shirt/display.webp+outerwear:coat@k/coat/display.webp"
      + "+footwear:boots@k/boots/display.webp",
    );
  });

  it("changes the key when a garment's photo changes, and lets a dress replace top and bottoms", () => {
    const a = planTryOn([garment("shirt", "tops")]);
    const b = planTryOn([garment("shirt", "tops", { imageKey: "k/shirt/new/display.webp" })]);
    expect(a?.key).not.toBe(b?.key);
    const dress = planTryOn([garment("dress", "dresses"), garment("jeans", "bottoms")]);
    expect(dress?.steps[0]).toMatchObject({ kind: "layer", garmentId: "dress", wear: "dress" });
    expect(dress?.steps).toHaveLength(2);
    // Dress looks carry their own version, kept under the back prefix too.
    expect(dress?.key.startsWith("dress3|dresses:dress@")).toBe(true);
    // A look with a dress uses the stronger model for every step; others do not.
    expect(dress?.steps[0]).toMatchObject({ strong: true });
    expect(planTryOn([garment("coat", "outerwear")])?.steps[0]).not.toHaveProperty("strong");
    const back = planTryOn([garment("dress", "dresses")], "back");
    expect(back?.key.startsWith("back4|dress3|")).toBe(true);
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
    expect(plan?.steps.map((step) => ("garmentId" in step ? `${step.kind}:${step.garmentId}` : step.kind)))
      .toEqual(["layer:dress", "layer:boots", "layer:scarf", "layer:tote", "cutout"]);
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
    expect(back?.key).toBe(`back4|${front?.key}`);
    expect(back?.steps).toEqual([{ kind: "turn" }, { kind: "cutout" }]);
  });
});
