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
  it("dresses in order, layers outerwear, puts shoes on, cuts out last, and leaves other accessories out", () => {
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
    expect(dress?.key.startsWith("dress2|dresses:dress@")).toBe(true);
    const back = planTryOn([garment("dress", "dresses")], "back");
    expect(back?.key.startsWith("back4|dress2|")).toBe(true);
    expect(lookKeyBody(back?.key ?? "")).toBe(lookKeyBody(dress?.key ?? ""));
    expect(isBackKey(dress?.key ?? "")).toBe(false);
  });

  it("carries a bag last, after the shoes, and never on its own", () => {
    const plan = planTryOn([garment("tote", "accessories", { name: "Structural Tote" }), garment("dress", "dresses")]);
    expect(plan?.steps.map((step) => ("garmentId" in step ? `${step.kind}:${step.garmentId}` : step.kind)))
      .toEqual(["layer:dress", "layer:tote", "cutout"]);
    expect(plan?.steps[1]).toMatchObject({ wear: "bag" });
    expect(plan?.key).toContain("accessories:tote@");
    expect(planTryOn([garment("tote", "accessories", { name: "Leather backpack" })])).toBeNull();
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
