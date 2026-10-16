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
    // Idle sway: the garment turns gently either side of the side facing the viewer, like a piece
    // on a hanger. Radians each way (0.6 ≈ 35°) and full sways per second.
    swayAmplitude: 0.6,
    swaySpeed: 0.12,
    // Seconds after the last drag or tap before the sway fades back in.
    swayResumeDelay: 2.5,
    // Drag sensitivity in radians per pixel; releasing past a quarter turn flips to the other side.
    dragRadiansPerPixel: 0.012,
    // How quickly the card settles onto a side after a drag or a tap-to-flip (higher is faster).
    settleRate: 7,
    // A pointer press that moves less than this many pixels is a tap, which flips the garment.
    tapMaxPixels: 6,
    // Forward bulge of the card's centre relative to its edges, in card widths.
    cardCurve: 0.06,
    // Gap between the front and back faces, in card widths; keeps the faces from flickering.
    cardGap: 0.012,
    // Starting camera distance for a single garment.
    cameraDistance: 2.6,
    // Zoom limits as multiples of the starting distance (applies to garment and look views).
    minZoomRatio: 0.65,
    maxZoomRatio: 1.55,
    // Darkness of the soft floor shadow (0–1).
    shadowOpacity: 0.22,
    // Look view: vertical gap between floating tiers, in card heights.
    lookTierGap: 0.02,
    // Look view: depth offset between neighbouring tiers, so layers separate when rotated.
    lookTierDepth: 0.06,
    // Look view: gentle bob of each tier; amplitude in card heights, speed in cycles per second.
    lookFloatAmplitude: 0.012,
    lookFloatSpeed: 0.18,
    // Look view: extra space around the stack when the camera frames it.
    lookFitPadding: 1.18,
  },
  modelStudio: {
    // Camera framing for an outfit from the floor to the collar, about 1.4 m, standing at the origin
    // (metres); the target is its middle so it sits centred with little space above.
    fov: 26,
    cameraHeight: 0.8,
    cameraDistance: 3.7,
    targetHeight: 0.68,
    // Zoom range and how far the view may tilt above or below eye level (radians from straight up).
    minDistance: 2,
    maxDistance: 5.5,
    minPolarAngle: 1.2,
    maxPolarAngle: 1.75,
    // Slow turn before the first drag (OrbitControls units); stops for good once the visitor drags.
    idleRotateSpeed: 0.7,
    // How much nearer the camera each dressing layer is drawn than the one under it (metres), so
    // an outer garment covers an inner one that pokes through it by less than this.
    layerDepthStep: 0.03,
  },
} as const;
