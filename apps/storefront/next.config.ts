import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare"
import type { NextConfig } from "next"

const apiOrigin = new URL(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787").origin
const cdnOrigin = process.env.NEXT_PUBLIC_CDN_BASE_URL
  ? new URL(process.env.NEXT_PUBLIC_CDN_BASE_URL).origin
  : null
const isDev = process.env.NODE_ENV !== "production"

// Next needs inline scripts for hydration payloads ('unsafe-inline'), and dev
// mode needs eval for React Refresh. challenges.cloudflare.com is Turnstile.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${cdnOrigin ? ` ${cdnOrigin}` : ""}`,
  // Slip uploads presign against the R2 S3 endpoint and PUT to it straight
  // from the browser (PayView), so the bucket host has to be reachable.
  `connect-src 'self' ${apiOrigin} https://*.r2.cloudflarestorage.com https://challenges.cloudflare.com${isDev ? " ws:" : ""}`,
  "font-src 'self'",
  "frame-src https://challenges.cloudflare.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ")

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
          { key: "Content-Security-Policy", value: csp },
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

// Enables bindings/ctx emulation while running `next dev`.
initOpenNextCloudflareForDev()
