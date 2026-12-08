import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  images: { remotePatterns: [
    { protocol: 'https', hostname: 'wxrzwmbzlmwjyuaiyfis.supabase.co', pathname: '/storage/v1/object/public/avatars/**' },
    { protocol: 'https', hostname: 'wxrzwmbzlmwjyuaiyfis.supabase.co', pathname: '/storage/v1/object/public/portfolio/**' },
  ] },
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
