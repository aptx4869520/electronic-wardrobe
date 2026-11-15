import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-build/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Remotion source project; it has its own lint and typecheck.
    "video/**",
    // A code-analysis tool's local working files (ignored by git).
    ".ua/**",
    // Third-party builds served as they are (ADR 0042).
  ]),
]);

export default eslintConfig;
