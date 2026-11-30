export const MOTION = {
  weather: {
    pressMs: 140,
    foldSeconds: 0.52,
  },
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
  // Home page wardrobe (ADR 0029): shares of the section's scroll, and the rail's layout.
  wardrobe: {
    doorsOpenBy: 0.3, // the doors are fully open at this share
    firstCentredAt: 0.28, // the first garment is at the centre here, the last at railEndsAt
    railEndsAt: 0.9,
    spacing: 0.9, // metres between hangers
    turnPerMetre: 0.9, // radians a garment is turned per metre from the centre (carousel look)
    maxTurn: 0.8, // about 46°: garments turn on their hooks, never far enough to face sideways
    swayAmplitude: 0.1, // gentle idle sway of every garment, radians
    swaySpeed: 0.35, // sway cycles per second
  },
  film: {
    // Share of the Film section that must be visible before the title film autoplays.
    visibleThreshold: 0.5,
  },
  // A piece's 3D view (owner, 2026-11-13): the photo tilts towards the pointer and flips to its back,
  // instead of turning a full circle, which showed it as a flat card.
  tilt: {
    // Largest tilt in degrees: around the vertical axis (left and right) and the horizontal one.
    maxTurn: 18,
    maxLean: 10,
    // Perspective distance in pixels; smaller looks deeper.
    perspective: 1100,
    // How far the floor shadow slides against the tilt, in pixels at the largest tilt.
    shadowShift: 26,
    // Springs for following the pointer and for the flip.
    follow: { stiffness: 170, damping: 20, mass: 0.6 },
    flip: { stiffness: 120, damping: 17, mass: 0.9 },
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
    fov: 26,
    // The outfit is stacked from the floor: shoes, bottoms, upper body, this far apart (metres).
    stackGap: 0.06,
    // The camera frames the stack's full height, and at least this width and height, with padding.
    frameWidth: 1.15,
    minFrameHeight: 1.2,
    framePadding: 1.22,
    // Zoom range relative to the framed distance.
    minZoomRatio: 0.55,
    maxZoomRatio: 1.5,
    // Turning: the idle sway and a drag both stay within this many radians of front or back
    // (0.6 ≈ 35°); generated garments are only reliable seen from the front and the back.
    swayAmplitude: 0.5,
    turnLimit: 0.6,
    // How much nearer the camera each dressing layer is drawn than the one under it (metres), so
    // an outer garment covers an inner one that pokes through it by less than this.
    layerDepthStep: 0.03,
    // A top (or dress) worn with outerwear is laid beside it, inner piece on the left, this far
    // apart (metres) whatever their widths. Both stay at the same depth: apart sideways they can
    // never cross, and a depth offset would make them slide over each other on screen when turned.
    pairGap: 0.08,
  },
} as const;
