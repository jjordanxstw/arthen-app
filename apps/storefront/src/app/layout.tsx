import "@arthen/ui/tokens.css"
import "@arthen/ui/styles.css"
import "./app.css"

import type { Metadata } from "next"
import type { ReactNode } from "react"
import { CartProvider } from "@/components/cart/CartProvider"
import { CustomCursor } from "@/components/fx/CustomCursor"
import { SITE_URL } from "@/lib/env"
import { getSite } from "@/lib/site"

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite()
  const title = site.seo.title ?? site.brandName
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: title, template: `%s — ${site.brandName}` },
    description: site.seo.description ?? undefined,
    openGraph: {
      siteName: site.brandName,
      title,
      description: site.seo.description ?? undefined,
      images: site.seo.ogImageKey ? [{ url: `/dev-media/${site.seo.ogImageKey}` }] : undefined,
      type: "website",
    },
  }
}

/**
 * Root shell: fonts + cart context only. Page chrome (header/footer) lives in
 * the (site) route group so chrome-free routes like /lookbook can opt out.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          href="/fonts/inter-latin-wght-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        {/* Mono carries prices/sizes — mostly below the fold on phones, so
            only desktop spends first-paint bandwidth preloading it. */}
        <link
          rel="preload"
          href="/fonts/jetbrains-mono-latin-wght-normal.woff2"
          as="font"
          type="font/woff2"
          media="(min-width: 640px)"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <CartProvider>{children}</CartProvider>
        <div className="sf-grain" aria-hidden="true" />
        <CustomCursor />
      </body>
    </html>
  )
}
