import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Шрифты для картинок-превью ссылок (opengraph-image)
  outputFileTracingIncludes: {
    '/opengraph-image': ['./src/lib/og/*.woff'],
    '/specialist/[id]/opengraph-image': ['./src/lib/og/*.woff'],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
