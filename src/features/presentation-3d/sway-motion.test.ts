import { describe, expect, it } from "vitest";
import {
  advanceSway,
  createSwayState,
  facingSide,
  releaseSway,
  type SwaySettings,
} from "@/features/presentation-3d/sway-motion";

const settings: SwaySettings = {
  swayAmplitude: 0.6,
  swaySpeed: 0.12,
  swayResumeDelay: 2.5,
  dragRadiansPerPixel: 0.012,
  settleRate: 7,
  tapMaxPixels: 6,
};

// Runs the frame loop for `seconds` at 60 fps and returns every rotation produced.
function run(state: ReturnType<typeof createSwayState>, seconds: number, startMs: number, reduced = false) {
  const rotations: number[] = [];
  for (let frame = 0; frame < seconds * 60; frame += 1) {
    rotations.push(advanceSway(state, 1 / 60, startMs + frame * (1000 / 60), settings, reduced));
  }
  return rotations;
}

describe("sway motion", () => {
  it("sways within ±35° of the front and never turns edge-on while idle", () => {
    const rotations = run(createSwayState(false), 20, 0);
    expect(Math.max(...rotations)).toBeGreaterThan(0.55);
    expect(Math.min(...rotations)).toBeLessThan(-0.55);
    expect(rotations.every((angle) => Math.abs(angle) <= 0.6 + 1e-9)).toBe(true);
    expect(rotations.every((angle) => facingSide(angle) === "front")).toBe(true);
  });

  it("flips to the back on a tap and settles there", () => {
    const state = createSwayState(false);
    releaseSway(state, 2, 0, settings, false);
    const rotations = run(state, 1.5, 0);
    expect(facingSide(rotations.at(-1) as number)).toBe("back");
    expect(Math.abs((rotations.at(-1) as number) - Math.PI)).toBeLessThan(0.01);
  });

  it("snaps a long drag to the far side and a short drag back to the near side", () => {
    const far = createSwayState(false);
    far.offset = 2.0; // dragged past a quarter turn
    releaseSway(far, 160, 0, settings, false);
    expect(facingSide(run(far, 1.5, 0).at(-1) as number)).toBe("back");

    const near = createSwayState(false);
    near.offset = 1.2; // under a quarter turn
    releaseSway(near, 100, 0, settings, false);
    expect(facingSide(run(near, 1.5, 0).at(-1) as number)).toBe("front");
  });

  it("holds still after an interaction, then fades the sway back in", () => {
    const state = createSwayState(false);
    releaseSway(state, 2, 0, settings, false);
    const during = run(state, 2, 0);
    const after = run(state, 6, 2000);
    const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
    expect(spread(during.slice(-30))).toBeLessThan(0.05);
    expect(spread(after)).toBeGreaterThan(0.5);
  });

  it("does not sway under reduced motion and flips without animation", () => {
    const state = createSwayState(true);
    expect(run(state, 5, 0, true).every((angle) => angle === 0)).toBe(true);
    releaseSway(state, 2, 0, settings, true);
    expect(advanceSway(state, 1 / 60, 10, settings, true)).toBeCloseTo(Math.PI);
  });
});
