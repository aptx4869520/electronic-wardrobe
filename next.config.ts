import type { NextConfig } from "next";
import { assertPublicEnvIsSafe } from "./src/lib/config/public-env-guard";

// Fails the build before any NEXT_PUBLIC_ value that looks like a secret reaches the browser.
assertPublicEnvIsSafe(process.env);

const nextConfig: NextConfig = {
  // Keep production validation from replacing the chunks used by a running dev preview.
  // Vercel expects the framework default output directory during deployment.
  distDir:
    process.env.VERCEL === "1"
      ? ".next"
      : process.env.NODE_ENV === "production"
        ? ".next-build"
        : ".next",
  // Sample pieces are read from disk when a new account signs in, and by the demo import on
  // Profile (ADR 0044).
  outputFileTracingIncludes: {
    "/api/auth/session": ["./src/features/samples/assets/**/*"],
    "/profile": ["./src/features/samples/assets/**/*"],
    // The body sliders' model, read by the server to draw a body (ADR 0054).
    "/model": ["./public/body/**/*"],
  },
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
