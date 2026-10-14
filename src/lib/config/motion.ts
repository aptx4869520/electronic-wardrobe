export const MOTION = {
  duration: {
    micro: 0.16,
    state: 0.26,
    section: 0.64,
    hero: 1,
  },
  easing: {
    enter: [0.22, 1, 0.36, 1] as const,
    exit: [0.4, 0, 1, 1] as const,
    emphasis: [0.16, 1, 0.3, 1] as const,
  },
  stagger: {
    text: 0.055,
    cards: 0.065,
    mobile: 0.035,
  },
  distance: {
    xs: 8,
    sm: 16,
    md: 24,
  },
  scale: {
    press: 0.985,
    hover: 1.015,
    mediaReveal: 1.04,
  },
  angle: {
    garmentTilt: 2.5,
    maxPointerTilt: 4,
  },
  spring: {
    stiffness: 260,
    damping: 30,
    mass: 0.8,
  },
  scroll: {
    triggerStart: "top 76%",
    revealOnce: true,
    scrub: 0.7,
  },
  media: {
    maxDevicePixelRatio: 2,
  },
  film: {
    // Share of the Film section that must be visible before the title film autoplays.
    visibleThreshold: 0.5,
  },
  turntable: {
    // Auto-rotation in OrbitControls units (2.0 ≈ one turn per 30 s at 60 fps); off under reduced motion.
    autoRotateSpeed: 1.1,
    // Seconds after the last drag before auto-rotation resumes.
    autoRotateResumeDelay: 4,
    // Forward bulge of the card's centre relative to its edges, in card widths.
    cardCurve: 0.06,
    // Gap between the front and back faces, in card widths; keeps the faces from flickering.
    cardGap: 0.012,
    cameraDistance: 2.6,
    minDistance: 1.7,
    maxDistance: 4,
    // Vertical orbit limits in radians from straight up; keeps the camera near eye level.
    minPolarAngle: 1.15,
    maxPolarAngle: 1.85,
    // Darkness of the soft floor shadow (0–1).
    shadowOpacity: 0.22,
  },
} as const;
