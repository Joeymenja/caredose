import type { NextConfig } from "next";

// Cache Components is off on purpose: every screen in an eMAR shows live,
// per-user data, so all routes render dynamically on each request.
const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (see Dockerfile).
  output: "standalone",
  // Lets the app run inside GitHub Codespaces, which serves it from *.app.github.dev.
  allowedDevOrigins: ["*.app.github.dev"],
  experimental: {
    // 12 MB so scanned consents and prescriptions can be uploaded to a record.
    serverActions: { allowedOrigins: ["*.app.github.dev", "localhost:3000"], bodySizeLimit: "12mb" },
  },
  // Basic browser protections for a health records app.
  async headers() {
    const prod = process.env.NODE_ENV === "production";
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          // Camera is allowed for this site only (barcode check on med cards).
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          ...(prod ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
        ],
      },
      // Patient data must never sit in a shared or browser cache.
      { source: "/((?!_next/static|icon.svg|manifest.webmanifest|sw.js).*)", headers: [{ key: "Cache-Control", value: "no-store" }] },
    ];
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
