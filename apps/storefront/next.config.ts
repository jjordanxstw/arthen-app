import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare"
import type { NextConfig } from "next"

// The Content-Security-Policy is per request (a nonce for Next's inline
// scripts) and is set by src/middleware.ts — see src/lib/csp.ts.
const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ]
  },
  // No on-screen dev tools indicator; compile/runtime errors still surface.
  devIndicators: false,
  // OpenNext consumes the standalone server build.
  output: "standalone",
  // Sharp backs Next's own optimizer, which we never use (custom Cloudflare
  // loader below) — keep its native binaries out of the Worker bundle.
  outputFileTracingExcludes: {
    "*": ["**/node_modules/sharp/**", "**/*.node"],
  },
  transpilePackages: ["@arthen/ui", "@arthen/contracts", "@arthen/core"],
  // View transitions (spec §11.6): Next 16 dropped the experimental
  // viewTransition flag. Navigation transitions come from the CSS
  // @view-transition rule in app.css plus the feature-detected React
  // <ViewTransition> wrapper in components/PageTransition.tsx.
  images: {
    // Never Next's optimizer — Cloudflare Image Transformations via our loader.
    loader: "custom",
    loaderFile: "./image-loader.ts",
    deviceSizes: [375, 640, 768, 1024, 1280, 1600, 1920],
    imageSizes: [96, 160, 256, 384],
  },
}

export default nextConfig

/**
 * Enables bindings/ctx emulation while running `next dev`.
 *
 * Persisted into the API's local state rather than our own: in production both
 * Workers bind the same KV namespace, and the holding flag is written by the
 * API and read here. Two separate local stores would mean the storefront never
 * sees the shop being closed — a bug that only shows up in development.
 */
initOpenNextCloudflareForDev({ persist: { path: "../api/.wrangler/state/v3" } })
