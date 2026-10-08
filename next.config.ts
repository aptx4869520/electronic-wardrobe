import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep production validation from replacing the chunks used by a running dev preview.
  distDir: process.env.NODE_ENV === "production" ? ".next-build" : ".next",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
