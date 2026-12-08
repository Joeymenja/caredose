import type { NextConfig } from "next";

// Cache Components is off on purpose: every screen in an eMAR shows live,
// per-user data, so all routes render dynamically on each request.
const nextConfig: NextConfig = {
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
