import type { NextConfig } from "next";
import { assertPublicEnvIsSafe } from "./src/lib/config/public-env-guard";
import { contentSecurityPolicy } from "./src/lib/security/content-security-policy";

// Fails the build before any NEXT_PUBLIC_ value that looks like a secret reaches the browser.
assertPublicEnvIsSafe(process.env);

const nextConfig: NextConfig = {
  // The planned Content-Security-Policy (ADR 0094), report-only until signed-in pages are checked on
  // Preview: violations show in the console without breaking anything. Then switch the header name to
  // Content-Security-Policy.
  async headers() {
    return [{
      source: "/:path*",
      headers: [{ key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicy(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", { development: process.env.NODE_ENV !== "production" }) }],
    }];
  },
  // Local Supabase Auth sends members back to 127.0.0.1 (supabase/config.toml site_url); let the dev
  // server serve its scripts there too. Development only.
  allowedDevOrigins: ["127.0.0.1"],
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
    "/auth/callback": ["./src/features/samples/assets/**/*"],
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
