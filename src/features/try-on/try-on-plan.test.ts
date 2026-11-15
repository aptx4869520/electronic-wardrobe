import { describe, expect, it } from "vitest";
import { describeGarment, isBackKey, lookKeyBody, planTryOn, SHADE_SEEDS, type TryOnGarment } from "@/features/try-on/try-on-plan";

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
      "studio-neutral-v15|bottoms:jeans@k/jeans/display.webp+tops:shirt@k/shirt/display.webp+outerwear:coat@k/coat/display.webp"
      + "+footwear:boots@k/boots/display.webp",
    );
  });

  it("names the mannequin in the key, so another body makes new pictures (ADR 0053)", () => {
    const look = [garment("shirt", "tops"), garment("jeans", "bottoms")];
    const ours = planTryOn(look);
    const other = planTryOn(look, "front", { id: "member-7" });
    expect(ours?.key.startsWith("studio-neutral-v15|")).toBe(true);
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
    // Dress looks carry their own version, kept under the back prefix too.
    expect(dress?.key.startsWith("dress4|studio-neutral-v15|dresses:dress@")).toBe(true);
    // A dress and a coat use the default model; a sleeveless piece of outerwear the stronger one.
    expect(dress?.steps[0]).not.toHaveProperty("strong");
    expect(planTryOn([garment("coat", "outerwear")])?.steps[0]).not.toHaveProperty("strong");
    expect(planTryOn([garment("vest", "outerwear", { subcategory: "sleeveless" })])?.steps[0]).toMatchObject({ strong: true });
    const back = planTryOn([garment("dress", "dresses")], "back");
    expect(back?.key.startsWith("back4|dress4|")).toBe(true);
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

  it("keys classic looks FASHN dresses apart from IDM-VTON's (ADR 0057)", () => {
    const look = [garment("jeans", "bottoms"), garment("shirt", "tops")];
    const idmVton = planTryOn(look);
    const fashn = planTryOn(look, "front", undefined, { fashn: true });
    expect(fashn?.key).toBe(`classic2|${idmVton?.key}`);
    expect(fashn?.steps).toEqual(idmVton?.steps);
    expect(planTryOn(look, "back", undefined, { fashn: true })?.key).toBe(`back4|classic2|${idmVton?.key}`);
    // A dress look does not use the classic steps' model, so its key does not change.
    const dress = [garment("dress", "dresses")];
    expect(planTryOn(dress, "front", undefined, { fashn: true })?.key).toBe(planTryOn(dress)?.key);
  });

  it("puts outerwear on with FASHN as an upper-body piece, keyed apart from the image model's (ADR 0079)", () => {
    const look = [garment("jeans", "bottoms"), garment("shirt", "tops"), garment("coat", "outerwear")];
    const imageModel = planTryOn(look);
    const fashn = planTryOn(look, "front", undefined, { fashn: true });
    expect(fashn?.key).toBe(`classic3|${imageModel?.key}`);
    expect(fashn?.steps.map((step) => step.kind)).toEqual(["dress", "dress", "dress", "cutout"]);
    expect(fashn?.steps[2]).toMatchObject({ kind: "dress", region: "upper_body", garmentId: "coat" });
    // Without FASHN's key the coat is still layered by the image model, worn open.
    expect(imageModel?.steps[2]).toMatchObject({ kind: "layer", wear: "outerwear", garmentId: "coat" });
    expect(planTryOn(look, "back", undefined, { fashn: true })?.key).toBe(`back4|classic3|${imageModel?.key}`);
  });

  describe("laid on by code (ADR 0052)", () => {
    const trousers = garment("pair", "bottoms", { subcategory: "trousers", name: "Pleated trousers", measurements: { waist: 38, total: 100 } });
    const shirt = garment("shirt", "tops", { name: "Linen shirt", measurements: { shoulder: 45, length: 74, sleeve: 60 } });
    const vest = garment("vest", "outerwear", { subcategory: "sleeveless", name: "Waistcoat", measurements: { shoulder: 34, length: 56.5 } });
    const label = (step: { kind: string }) => ("garmentId" in step ? `${step.kind}:${step.garmentId}` : step.kind);

    it("lays the clothing on, shades it with each seed in turn, adds shoes and the bag, then keeps ADR 0026's steps as the fallback", () => {
      const plan = planTryOn([vest, garment("boots", "footwear"), shirt, trousers, garment("tote", "bags")]);
      expect(plan?.steps.map(label)).toEqual([
        "lay", "shade", "shade", "shade", "layer:boots", "layer:tote", "cutout",
        "dress:pair", "dress:shirt", "layer:vest", "layer:boots", "layer:tote", "cutout",
      ]);
      expect(plan?.fallback).toBe(7);
      expect(plan?.steps[0]).toEqual({
        kind: "lay",
        pieces: [
          { garmentId: "pair", imageKey: "k/pair/display.webp", kind: "trousers", measurements: { waist: 38, total: 100 } },
          { garmentId: "shirt", imageKey: "k/shirt/display.webp", kind: "top", measurements: { shoulder: 45, length: 74, sleeve: 60 } },
          { garmentId: "vest", imageKey: "k/vest/display.webp", kind: "sleeveless", measurements: { shoulder: 34, length: 56.5 } },
        ],
      });
      expect(plan?.steps.slice(1, 4)).toEqual(SHADE_SEEDS.map((seed) => ({
        kind: "shade", seed, description: "Waistcoat over Linen shirt over Pleated trousers",
      })));
      expect(plan?.key).toBe(
        "layers2|studio-neutral-v15|bottoms:pair@k/pair/display.webp#trousers~waist=38,total=100"
        + "+tops:shirt@k/shirt/display.webp#top~shoulder=45,length=74,sleeve=60"
        + "+outerwear:vest@k/vest/display.webp#sleeveless~shoulder=34,length=56.5"
        + "+footwear:boots@k/boots/display.webp+bags:tote@k/tote/display.webp",
      );
    });

    it("makes a new picture when a size changes, and turns the back from it as before", () => {
      const a = planTryOn([shirt, trousers]);
      const b = planTryOn([shirt, { ...trousers, measurements: { waist: 38, rise: 30, inseam: 72 } }]);
      expect(a?.key).not.toBe(b?.key);
      const back = planTryOn([shirt, trousers], "back");
      expect(back?.key).toBe(`back4|${a?.key}`);
      expect(back?.steps).toEqual([{ kind: "turn" }, { kind: "cutout" }]);
      expect(lookKeyBody(back?.key ?? "")).toBe(lookKeyBody(a?.key ?? ""));
    });

    it("keeps ADR 0026's steps, and its key, when any clothing piece cannot be laid on", () => {
      const classic = (garments: readonly TryOnGarment[]) => {
        const plan = planTryOn(garments);
        expect(plan?.fallback).toBeUndefined();
        expect(plan?.key.startsWith("layers2|")).toBe(false);
        return plan;
      };
      // Only the shoulder; a skirt; trousers with neither total nor rise + inseam; bottoms of no kind.
      classic([{ ...shirt, measurements: { shoulder: 45 } }, trousers]);
      classic([shirt, garment("skirt", "bottoms", { subcategory: "skirt", measurements: { waist: 38, total: 70 } })]);
      classic([shirt, { ...trousers, measurements: { waist: 38, rise: 30 } }]);
      expect(classic([shirt, { ...trousers, subcategory: null }])?.key)
        .toBe("studio-neutral-v15|bottoms:pair@k/pair/display.webp+tops:shirt@k/shirt/display.webp");
      // A dress look stays a dress look, whatever its other pieces have.
      expect(classic([garment("dress", "dresses"), shirt])?.key.startsWith("dress4|")).toBe(true);
    });
  });
});
