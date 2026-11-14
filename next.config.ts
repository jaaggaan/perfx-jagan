import type { NextConfig } from "next";

// Cache Components is off: every screen in PerfX is per-user and per-brand,
// so pages are rendered on request. Turn it on later for public pages if needed.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: { bodySizeLimit: "25mb" },
  },
};

export default nextConfig;
