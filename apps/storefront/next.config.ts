import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare"
import type { NextConfig } from "next"

const nextConfig: NextConfig = {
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
