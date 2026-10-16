import { describe, expect, it } from "vitest";
import {
  advanceSway,
  createSwayState,
  facingSide,
  flipSway,
  limitDrag,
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
function run(state: ReturnType<typeof createSwayState>, seconds: number, startMs: number) {
  const rotations: number[] = [];
  for (let frame = 0; frame < seconds * 60; frame += 1) {
    rotations.push(advanceSway(state, 1 / 60, startMs + frame * (1000 / 60), settings));
  }
  return rotations;
}

describe("sway motion", () => {
  it("sways within ±35° of the front and never turns edge-on while idle", () => {
    const rotations = run(createSwayState(), 20, 0);
    expect(Math.max(...rotations)).toBeGreaterThan(0.55);
    expect(Math.min(...rotations)).toBeLessThan(-0.55);
    expect(rotations.every((angle) => Math.abs(angle) <= 0.6 + 1e-9)).toBe(true);
    expect(rotations.every((angle) => facingSide(angle) === "front")).toBe(true);
  });

  it("flips to the back on a tap and settles there", () => {
    const state = createSwayState();
    releaseSway(state, 2, 0, settings);
    const rotations = run(state, 1.5, 0);
    expect(facingSide(rotations.at(-1) as number)).toBe("back");
    expect(Math.abs((rotations.at(-1) as number) - Math.PI)).toBeLessThan(0.01);
  });

  it("snaps a long drag to the far side and a short drag back to the near side", () => {
    const far = createSwayState();
    far.offset = 2.0; // dragged past a quarter turn
    releaseSway(far, 160, 0, settings);
    expect(facingSide(run(far, 1.5, 0).at(-1) as number)).toBe("back");

    const near = createSwayState();
    near.offset = 1.2; // under a quarter turn
    releaseSway(near, 100, 0, settings);
    expect(facingSide(run(near, 1.5, 0).at(-1) as number)).toBe("front");
  });

  it("holds still after an interaction, then fades the sway back in", () => {
    const state = createSwayState();
    releaseSway(state, 2, 0, settings);
    const during = run(state, 2, 0);
    const after = run(state, 6, 2000);
    const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
    expect(spread(during.slice(-30))).toBeLessThan(0.05);
    expect(spread(after)).toBeGreaterThan(0.5);
  });

  it("flips on request and keeps a limited drag within its bounds", () => {
    const state = createSwayState();
    flipSway(state, 0, settings);
    expect(facingSide(run(state, 1.5, 0).at(-1) as number)).toBe("back");
    expect(limitDrag(1.4, 0.6)).toBe(0.6);
    expect(limitDrag(-2, 0.6)).toBe(-0.6);
    expect(limitDrag(0.2, 0.6)).toBe(0.2);
  });

  it("turns the way a drag carried past its limit was going", () => {
    const state = createSwayState();
    state.offset = -0.6;
    flipSway(state, 0, settings, -1);
    // The turn starts where the drag left off and keeps going the same way, to the back.
    expect(state.side + state.offset).toBeCloseTo(-0.6);
    expect(state.offset).toBeGreaterThan(0);
    expect(facingSide(run(state, 1.5, 0).at(-1) as number)).toBe("back");
  });
});
