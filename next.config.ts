import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Keep production validation from replacing the chunks used by a running dev preview.
  distDir: process.env.NODE_ENV === "production" ? ".next-build" : ".next",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: path.resolve(process.cwd()),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
