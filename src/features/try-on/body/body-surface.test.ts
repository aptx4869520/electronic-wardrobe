import { describe, expect, it } from "vitest";
import { sectionCurve } from "@/features/try-on/body/body-surface";

const heights = [.525, .555, .575, .645, .735, .805, .87];
describe("connected torso sections", () => {
  it("does not add a rib bulge between a smaller waist and chest", () => {
    const curve = sectionCurve(heights, [82, 82, 82, 65, 72, 64.8, 36]);
    for (let h = .645; h <= .735; h += .0005) {
      expect(curve(h)).toBeGreaterThanOrEqual(65 - 1e-8);
      expect(curve(h)).toBeLessThanOrEqual(72 + 1e-8);
    }
  });
  it("forms one abdominal maximum when waist is larger than chest and hips", () => {
    const curve = sectionCurve(heights, [100, 100, 100, 112, 98, 88.2, 36]);
    let direction = 1;
    let turns = 0;
    let last = curve(.575);
    for (let h = .5755; h <= .735; h += .0005) {
      const value = curve(h);
      const next = Math.sign(value - last);
      if (next && next !== direction) { turns += 1; direction = next; }
      expect(value).toBeLessThanOrEqual(112 + 1e-8);
      last = value;
    }
    expect(turns).toBe(1);
    expect(curve(.645)).toBeCloseTo(112, 8);
  });
  it("does not move the hip plateau when only waist changes", () => {
    const a = sectionCurve(heights, [98, 98, 98, 70, 94, 84.6, 36]);
    const b = sectionCurve(heights, [98, 98, 98, 110, 94, 84.6, 36]);
    for (let h = .555; h <= .575; h += .001) expect(a(h)).toBeCloseTo(b(h), 10);
  });
});
