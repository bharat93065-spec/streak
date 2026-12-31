/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  poweredByHeader: false,
  compress: true,
  compiler: {
    removeConsole: { exclude: ['error'] },
  },
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'image.tmdb.org' }],
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 86400,
  },
  async headers() {
    const cdnHeaders = [
      { key: 'CDN-Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=86400' },
      { key: 'Cloudflare-CDN-Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=86400' },
    ];
    return [
      { source: '/', headers: cdnHeaders },
      { source: '/search', headers: cdnHeaders },
      { source: '/movies', headers: cdnHeaders },
      { source: '/movies/:path*', headers: cdnHeaders },
      { source: '/shows', headers: cdnHeaders },
      { source: '/shows/:path*', headers: cdnHeaders },
      { source: '/discover', headers: cdnHeaders },
      { source: '/movie/:path*', headers: cdnHeaders },
      { source: '/tv/:path*', headers: cdnHeaders },
      { source: '/embed/:path*', headers: cdnHeaders },
    ];
  },
  serverExternalPackages: [
    "playwright",
    "playwright-core",
    "@sparticuz/chromium",
    "p-limit",
  ],
  outputFileTracingIncludes: {
    "/api/extract": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals.push(({ request }, callback) => {
        if (
          request === "playwright" ||
          request === "playwright-core" ||
          request === "@sparticuz/chromium" ||
          request === "electron"
        ) {
          return callback(null, "commonjs " + request);
        }
        callback();
      });
    } else {
      config.resolve.fallback = { ...config.resolve.fallback, fs: false };
    }
    return config;
  },
};

export default nextConfig;
