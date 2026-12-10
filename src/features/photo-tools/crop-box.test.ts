import { describe, expect, it } from "vitest";
import { cropBox, dragCrop } from "./crop-box";

const portrait = { width: 600, height: 800 };
describe("crop on the picture", () => {
  it("fits the largest box and leaves one way to move", () => {
    expect(cropBox(portrait, { ratio: "1:1", x: 50, y: 50 })).toMatchObject({ width: 1, height: 0.75, left: 0, top: 0.125, axis: "y" });
    expect(cropBox(portrait, { ratio: "9:16", x: 100, y: 50 })).toMatchObject({ height: 1, axis: "x" });
    expect(cropBox(portrait, { ratio: "3:4", x: 50, y: 50 }).axis).toBeNull();
  });
  it("follows the pointer and stops at the edges", () => {
    const start = { ratio: "1:1", x: 50, y: 50 } as const;
    expect(dragCrop(portrait, start, 0.5, 0.0625).y).toBe(75);
    expect(dragCrop(portrait, start, 0.5, 0).x).toBe(50);
    expect(dragCrop(portrait, start, 0, 1).y).toBe(100);
    expect(dragCrop(portrait, { ...start, ratio: "3:4" }, 1, 1)).toEqual({ ...start, ratio: "3:4" });
  });
});
