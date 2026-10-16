import { describe, expect, it } from "vitest";
import { layoutLook } from "@/features/presentation-3d/look-layout";

const options = { tierGap: 0.02, tierDepth: 0.06 };

describe("look layout", () => {
  it("leaves clear space between trousers and the shoes below them", () => {
    const { items } = layoutLook(
      [
        { id: "shoes", category: "footwear" },
        { id: "trousers", category: "bottoms" },
      ],
      options,
    );
    const trousers = items.find((item) => item.id === "trousers")!;
    const shoes = items.find((item) => item.id === "shoes")!;
    const gap = trousers.position[1] - trousers.scale / 2 - (shoes.position[1] + shoes.scale / 2);
    expect(gap).toBeGreaterThanOrEqual(0.14);
  });

  it("stacks tiers top to bottom in body order and centres the stack", () => {
    const layout = layoutLook(
      [
        { id: "trousers", category: "bottoms" },
        { id: "coat", category: "outerwear" },
      ],
      options,
    );
    const [coat, trousers] = layout.items;
    expect(coat.id).toBe("coat");
    expect(coat.position[1]).toBeGreaterThan(trousers.position[1]);
    expect(coat.position[1] + coat.scale / 2).toBeCloseTo(layout.height / 2);
  });
});
