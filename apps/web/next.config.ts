import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/core/i18n/request.ts");

const nextConfig: NextConfig = {
  // cacheComponents is off for now: Auth.js v5 and next-intl don't support it yet.
  // Revisit once both libraries document Cache Components support.
  transpilePackages: ["@pandora/shared"],
  experimental: {
    // Admin image uploads (max 2 MB each, see core/media/storage.ts) + form overhead
    serverActions: { bodySizeLimit: "3mb" },
  },
  // nginx (aaPanel) caches proxied pages and obeys the one-year s-maxage of static pages, so visitors kept
  // seeing the old site after a deploy. X-Accel-Expires: 0 tells nginx not to store them; Next has its own cache.
  // Files under _next/static have a new name in every build and may stay cached.
  async headers() {
    return [{ source: "/((?!_next/static/).*)", headers: [{ key: "X-Accel-Expires", value: "0" }] }];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "cdn.discordapp.com" },
    ],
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

export default withNextIntl(nextConfig);
