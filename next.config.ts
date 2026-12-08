import type { NextConfig } from "next";

// Cache Components is off on purpose: every screen in an eMAR shows live,
// per-user data, so all routes render dynamically on each request.
const nextConfig: NextConfig = {
  // Lets the app run inside GitHub Codespaces, which serves it from *.app.github.dev.
  allowedDevOrigins: ["*.app.github.dev"],
  experimental: {
    serverActions: { allowedOrigins: ["*.app.github.dev", "localhost:3000"] },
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
