// Estimates a relative depth map of a garment cutout, from which the browser builds its 3D relief
// (ADR 0025). Server only. Optional: a garment without one is shown with rounded thickness only.

export interface DepthEstimator {
  readonly version: string;
  // `source` is a data URI or a URL the provider can read. Resolves to greyscale PNG bytes,
  // brighter where the garment is nearer the camera.
  estimateDepth(source: string): Promise<Uint8Array>;
}
