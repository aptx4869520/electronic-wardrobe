// Pure motion rules for SwayRig, kept free of three.js and React so they can be tested directly.

export interface SwaySettings {
  readonly swayAmplitude: number;
  readonly swaySpeed: number;
  readonly swayResumeDelay: number;
  readonly dragRadiansPerPixel: number;
  readonly settleRate: number;
  readonly tapMaxPixels: number;
}

export interface SwayState {
  side: number; // 0 = front, π = back (accumulates; only its value mod 2π matters)
  offset: number; // drag or settle offset from the rest side, in radians
  phase: number;
  swayWeight: number;
  resumeAt: number; // ms timestamp before which the idle sway stays faded out
}

export function createSwayState(reducedMotion: boolean): SwayState {
  return { side: 0, offset: 0, phase: 0, swayWeight: reducedMotion ? 0 : 1, resumeAt: 0 };
}

// A drag of `travelledPixels` (largest horizontal distance) has just ended at the current offset.
// A tap flips to the other side; a drag snaps to whichever side it ended nearest to. The offset
// keeps the card where it is on screen and then settles to zero in `advanceSway`.
export function releaseSway(
  state: SwayState,
  travelledPixels: number,
  now: number,
  settings: SwaySettings,
  reducedMotion: boolean,
): void {
  if (travelledPixels < settings.tapMaxPixels) {
    state.side += Math.PI;
    state.offset -= Math.PI;
  } else {
    const turns = Math.round(state.offset / Math.PI);
    state.side += turns * Math.PI;
    state.offset -= turns * Math.PI;
  }
  if (reducedMotion) state.offset = 0;
  state.resumeAt = now + settings.swayResumeDelay * 1000;
}

// Advances one frame while no pointer is down and returns the rotation to apply.
export function advanceSway(
  state: SwayState,
  deltaSeconds: number,
  now: number,
  settings: SwaySettings,
  reducedMotion: boolean,
): number {
  const step = Math.min(deltaSeconds, 0.1);
  state.offset *= Math.exp(-settings.settleRate * step);
  const swaying = !reducedMotion && now >= state.resumeAt;
  state.swayWeight = Math.min(1, Math.max(0, state.swayWeight + (swaying ? step : -step * 4)));
  if (!reducedMotion) state.phase += step * settings.swaySpeed * Math.PI * 2;
  return state.side + state.offset + Math.sin(state.phase) * settings.swayAmplitude * state.swayWeight;
}

// Which face the viewer sees at a rotation: front for angles nearer 0, back for angles nearer π.
export function facingSide(rotation: number): "front" | "back" {
  return Math.cos(rotation) >= 0 ? "front" : "back";
}
