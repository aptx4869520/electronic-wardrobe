import { describe, expect, it } from "vitest";

import { alignment, compose, flatten, shadingFrom, smooth, type Layer, type Picture } from "@/features/try-on/layering/shade";

// The shading's arithmetic on small pictures. Against the experiment's own pictures (three looks,
// 2026-10-31) it matched real_experiment.py within 0.15 of 255 on the cloth and 0.01 in alignment.
const W = 40;
const H = 60;
const filled = (value: number, channels = 1) => new Float32Array(W * H * channels).fill(value);
// A grey picture with a darker box where the piece is.
function withBox(ground: number, box: number): { picture: Picture; layer: Layer } {
  const rgb = filled(ground, 3);
  const alpha = filled(0);
  for (let y = 15; y < 45; y += 1) {
    for (let x = 10; x < 30; x += 1) {
      alpha[y * W + x] = 1;
      rgb.fill(box, (y * W + x) * 3, (y * W + x) * 3 + 3);
    }
  }
  return { picture: { width: W, height: H, rgb }, layer: { rgb: filled(box, 3), alpha } };
}

describe("layering shade", () => {
  it("blurs without changing an even picture", () => {
    expect(Array.from(smooth(filled(7), W, H, 3)).every((value) => Math.abs(value - 7) < 1e-4)).toBe(true);
  });

  it("evens a piece's light out to its middle brightness", () => {
    const { layer } = withBox(200, 80);
    const rgb = Float32Array.from(layer.rgb, (value, i) => (Math.floor(i / 3) % W < 20 ? value * 1.5 : value));
    const flat = flatten(rgb, layer.alpha, W, H, 100);
    const left = flat[(30 * W + 12) * 3];
    const right = flat[(30 * W + 27) * 3];
    expect(Math.abs(left - right)).toBeLessThan(Math.abs(rgb[(30 * W + 12) * 3] - rgb[(30 * W + 27) * 3]));
  });

  it("lays a piece over the mannequin, keeps the arms on top, and takes the model's shade only", () => {
    const base = withBox(200, 200).picture;
    const { picture: model, layer } = withBox(200, 80);
    const noArms = filled(0);
    const composite = compose(base, [layer], noArms);
    expect(composite.rgb[(30 * W + 20) * 3]).toBeCloseTo(80, 3);
    expect(compose(base, [layer], filled(1)).rgb[(30 * W + 20) * 3]).toBeCloseTo(200, 3);
    // The model drew the piece's left half 20% darker: the gain follows it, softened by ^0.6.
    const darker = Float32Array.from(model.rgb, (value, i) => (Math.floor(i / 3) % W < 20 && Math.floor(i / 3 / W) >= 15 && Math.floor(i / 3 / W) < 45 ? value * 0.8 : value));
    const [gain] = shadingFrom({ ...model, rgb: darker }, composite, [layer], noArms);
    expect(gain[30 * W + 12]).toBeLessThan(gain[30 * W + 27]);
    expect(gain[30 * W + 27]).toBeLessThanOrEqual(1.35 ** 0.6);
  });

  it("scores a picture that keeps the piece's outline as lined up, and a blank one as not", () => {
    const { picture, layer } = withBox(200, 80);
    expect(alignment(picture, [layer])).toBe(1);
    expect(alignment({ width: W, height: H, rgb: filled(200, 3) }, [layer])).toBe(0);
  });
});
