// The outline check's threshold (ADR 0074), shared by the server and the touch-up's warning.
// Measured on one asymmetric coat (2026-11-13): the packshot that dropped its long front panel
// scored 0.53, the faithful back packshot 0.85, and a packshot redrawn with a shape note 0.73.
// Below this, a packshot is taken to have changed the piece's shape. A wrong call costs one click
// (the other version is kept beside it).
export const SILHOUETTE_MIN_AGREEMENT = 0.65;
