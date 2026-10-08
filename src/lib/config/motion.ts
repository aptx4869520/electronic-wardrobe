export const MOTION = {
  duration: {
    quick: 0.18,
    standard: 0.36,
    deliberate: 0.72,
  },
  easing: {
    standard: [0.22, 1, 0.36, 1] as const,
  },
  stagger: {
    cards: 0.06,
  },
  angle: {
    garmentTilt: 2.5,
  },
} as const;
