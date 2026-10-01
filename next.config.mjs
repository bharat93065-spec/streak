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
  experimental: {
    serverComponentsExternalPackages: [
      "playwright",
      "playwright-core",
      "@sparticuz/chromium",
      "p-limit",
    ],
    outputFileTracingIncludes: {
      "/api/extract": ["./node_modules/@sparticuz/chromium/bin/**"],
    },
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
