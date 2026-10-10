import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep production validation from replacing the chunks used by a running dev preview.
  // Vercel expects the framework default output directory during deployment.
  distDir:
    process.env.VERCEL === "1"
      ? ".next"
      : process.env.NODE_ENV === "production"
        ? ".next-build"
        : ".next",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
