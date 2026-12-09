import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: 'standalone',
  allowedDevOrigins: ['*.run.app'],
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
    '/events/opengraph-image': ['./src/lib/og/*.woff'],
    '/events/[slug]/opengraph-image': ['./src/lib/og/*.woff'],
    '/specialists/[category]/opengraph-image': ['./src/lib/og/*.woff'],
  },
  async redirects() {
    return [
      // AZUKITA Digital переехал с /prokonkurs на /digital
      { source: '/prokonkurs', destination: '/digital', permanent: true },
      { source: '/prokonkurs/:path*', destination: '/digital/:path*', permanent: true },
      {
        source: '/specialists/organizator',
        destination: '/organizatsiya-prazdnikov',
        permanent: true,
      },
      {
        source: '/specialists/%D0%BE%D1%80%D0%B3%D0%B0%D0%BD%D0%B8%D0%B7%D0%B0%D1%82%D0%BE%D1%80',
        destination: '/organizatsiya-prazdnikov',
        permanent: true,
      },
    ]
  },
  // Service worker всегда свежий: иначе телефоны могут неделями держать старую версию
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ]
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
