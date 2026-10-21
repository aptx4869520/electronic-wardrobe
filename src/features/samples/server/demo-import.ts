import "server-only";

// Test aid (ADR 0044 addendum): copying the whole demo wardrobe into the signed-in member's own
// account. Shown only where DEMO_IMPORT_ENABLED=1 (Preview, local); off in production by default.
export function isDemoImportEnabled(): boolean {
  return process.env.DEMO_IMPORT_ENABLED?.trim() === "1";
}
