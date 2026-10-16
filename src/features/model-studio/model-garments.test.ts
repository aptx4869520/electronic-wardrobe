import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { mockOutfits } from "@/mocks/outfits";
import {
  clampSize,
  decodeLook,
  decodeSizes,
  encodeLook,
  encodeSizes,
  garmentModelUrl,
  LAYER,
  lookGarments,
  MODEL_GARMENTS,
  MODEL_SLOTS,
  setSize,
  stackOutfit,
  stagePiecesOf,
  toggleGarment,
  tryOnImageUrl,
  demoTryOnUrl,
  type ModelLook,
} from "@/features/model-studio/model-garments";

describe("model studio looks", () => {
  it("keeps one garment per slot and lets a dress replace tops and bottoms", () => {
    let look = toggleGarment({}, "garment_white_poplin_shirt");
    look = toggleGarment(look, "garment_graphite_trousers");
    look = toggleGarment(look, "garment_acid_knit");
    expect(look).toEqual({ top: "garment_acid_knit", bottom: "garment_graphite_trousers" });

    look = toggleGarment(look, "garment_column_dress");
    expect(look).toEqual({ dress: "garment_column_dress" });

    look = toggleGarment(look, "garment_ink_denim");
    expect(look).toEqual({ bottom: "garment_ink_denim" });
  });

  it("removes a garment when it is selected again and ignores unknown IDs", () => {
    const look = toggleGarment({}, "garment_mesh_trainers");
    expect(toggleGarment(look, "garment_mesh_trainers")).toEqual({});
    expect(toggleGarment(look, "garment_unknown")).toBe(look);
  });

  it("uses each shoe's and bag's whole model, whatever else is worn", () => {
    const [boots, bag] = lookGarments({ shoes: "garment_square_boots", bag: "garment_structural_tote" });
    expect(garmentModelUrl(boots)).toBe("/models/garments/square-toe-boots.glb");
    expect(garmentModelUrl(bag)).toBe("/models/garments/structural-tote.glb");
  });

  it("round-trips a look through the URL and drops unknown or conflicting IDs", () => {
    const look = decodeLook("garment_slate_blazer,garment_acid_knit,garment_ink_denim");
    expect(decodeLook(encodeLook(look))).toEqual(look);
    expect(decodeLook("garment_column_dress,nope,garment_acid_knit")).toEqual({ top: "garment_acid_knit" });
    expect(decodeLook(null)).toEqual({});
    expect(lookGarments(look).map((garment) => garment.slot)).toEqual(["outer", "top", "bottom"]);
  });

  it("stacks shoes, bottoms and the upper body so they clear each other by the gap", () => {
    const stack = stackOutfit(
      { feet: { min: 0, max: 0.13 }, legs: { min: 0.07, max: 0.97 }, torso: { min: 0.28, max: 1.36 } },
      0.06,
    );
    expect(stack.lifts.feet).toBe(0);
    expect(stack.lifts.legs).toBeCloseTo(0.12);
    expect(stack.lifts.torso).toBeCloseTo(0.97 + 0.12 + 0.06 - 0.28);
    expect(stack.top).toBeCloseTo(1.36 + stack.lifts.torso);
    // Groups already clear of each other stay where they are, and missing groups are skipped.
    expect(stackOutfit({ feet: { min: 0, max: 0.13 }, torso: { min: 0.23, max: 1.36 } }, 0.06).lifts.torso).toBe(0);
    expect(stackOutfit({}, 0.06).top).toBe(0);
  });

  it("keeps sizes between 80 and 120 percent in steps of 5 and drops the default", () => {
    expect(clampSize(150)).toBe(120);
    expect(clampSize(62)).toBe(80);
    expect(clampSize(103)).toBe(105);
    expect(clampSize(Number.NaN)).toBe(100);
    const sizes = setSize(setSize({}, "garment_black_wool_coat", 115), "garment_white_poplin_shirt", 100);
    expect(sizes).toEqual({ garment_black_wool_coat: 115 });
    expect(setSize(sizes, "garment_black_wool_coat", 100)).toEqual({});
  });

  it("round-trips sizes through the URL for pieces in the look only", () => {
    const look = decodeLook("garment_black_wool_coat,garment_white_poplin_shirt");
    const sizes = { garment_black_wool_coat: 110, garment_ink_denim: 90 };
    expect(encodeSizes(sizes, look)).toBe("garment_black_wool_coat:110");
    expect(decodeSizes("garment_black_wool_coat:110,nope:90,garment_acid_knit:300")).toEqual({
      garment_black_wool_coat: 110,
      garment_acid_knit: 120,
    });
    expect(decodeSizes(null)).toEqual({});
  });

  it("layers garments in dressing order, outerwear over tops over bottoms over shoes", () => {
    expect(LAYER.shoes).toBeLessThan(LAYER.bottom);
    expect(LAYER.bottom).toBeLessThan(LAYER.top);
    expect(LAYER.top).toBe(LAYER.dress);
    expect(LAYER.top).toBeLessThan(LAYER.outer);
    expect(LAYER.outer).toBeLessThan(LAYER.bag);
    expect(Object.keys(LAYER).sort()).toEqual(MODEL_SLOTS.map(({ slot }) => slot).sort());
  });

  it("has a model file for every shoe and bag, and cutouts and depth maps for every relief", () => {
    const publicDir = path.resolve(__dirname, "../../../public");
    for (const garment of MODEL_GARMENTS) {
      const files = garment.height
        ? ["cutouts", "backs"].map((folder) => `/mock/garments/${folder}/${garment.file}.png`)
          .concat([`/mock/garments/depth/${garment.file}.png`, `/mock/garments/depth/${garment.file}-back.png`])
        : [garmentModelUrl(garment)];
      for (const file of files) expect(existsSync(path.join(publicDir, file)), file).toBe(true);
    }
    expect(MODEL_GARMENTS.filter((garment) => !garment.height).map((garment) => garment.slot).sort())
      .toEqual(["bag", "shoes", "shoes"]);
  });

  it("names the try-on picture by the clothing worn, in dressing order, leaving out shoes and bags", () => {
    expect(tryOnImageUrl({})).toBe("/tryon/base.webp");
    expect(tryOnImageUrl({ bag: "garment_structural_tote" })).toBe("/tryon/base.webp");
    expect(tryOnImageUrl({ dress: "garment_column_dress", shoes: "garment_square_boots" }))
      .toBe("/tryon/dress-column-dress__shoes-square-toe-boots.webp");
    expect(tryOnImageUrl({ outer: "garment_slate_blazer", top: "garment_white_poplin_shirt", bottom: "garment_ink_denim" }))
      .toBe("/tryon/bottom-ink-denim__top-white-poplin-shirt__outer-slate-blazer.webp");
  });

  it("has a try-on picture for every combination of clothing the page allows", () => {
    const publicDir = path.resolve(__dirname, "../../../public");
    const ids = (slot: string) => [undefined, ...MODEL_GARMENTS.filter((garment) => garment.slot === slot).map((garment) => garment.id)];
    for (const bottom of ids("bottom")) {
      for (const upper of [...ids("top"), ...ids("dress").slice(1)]) {
        for (const outer of ids("outer")) {
          let look: ModelLook = {};
          for (const id of [bottom, upper, outer]) if (id) look = toggleGarment(look, id);
          const url = tryOnImageUrl(look);
          expect(existsSync(path.join(publicDir, url)), url).toBe(true);
        }
      }
    }
  });

  it("has a try-on picture, shoes included, for every saved demo look", () => {
    const publicDir = path.resolve(__dirname, "../../../public");
    for (const outfit of mockOutfits) {
      const url = demoTryOnUrl(outfit.garmentIds);
      expect(url, outfit.name).toMatch(/shoes-/);
      expect(existsSync(path.join(publicDir, url as string)), url as string).toBe(true);
    }
    expect(demoTryOnUrl(["garment_structural_tote"])).toBeNull();
  });

  it("shows demo shoes and bags as their models and all clothing as reliefs, skipping those without an image", () => {
    const member = {
      id: "garment_member_1",
      category: "tops" as const,
      imageUrl: "https://storage.example/front.webp",
      depthImageUrl: "https://storage.example/depth.png",
    };
    const pieces = stagePiecesOf([
      { id: "garment_ink_denim", category: "bottoms", imageUrl: "/mock/garments/cutouts/ink-denim.png" },
      { id: "garment_mesh_trainers", category: "footwear", imageUrl: "/mock/garments/cutouts/mesh-trainers.png" },
      member,
      { id: "garment_member_2", category: "footwear", imageUrl: "/placeholder.svg" },
    ], "/placeholder.svg");
    expect(pieces).toEqual([
      {
        key: "garment_ink_denim",
        slot: "bottom",
        model: {
          kind: "relief",
          source: {
            key: "garment_ink_denim",
            category: "bottoms",
            height: 1.04,
            front: "/mock/garments/cutouts/ink-denim.png",
            back: "/mock/garments/backs/ink-denim.png",
            frontDepth: "/mock/garments/depth/ink-denim.png",
            backDepth: "/mock/garments/depth/ink-denim-back.png",
          },
        },
      },
      { key: "garment_mesh_trainers", slot: "shoes", model: { kind: "glb", url: "/models/garments/mesh-trainers.glb" } },
      {
        key: "garment_member_1",
        slot: "top",
        model: {
          kind: "relief",
          source: {
            key: "garment_member_1",
            category: "tops",
            front: member.imageUrl,
            back: undefined,
            frontDepth: member.depthImageUrl,
            backDepth: undefined,
          },
        },
      },
    ]);
  });
});
