import "@arthen/ui/tokens.css"
import { headers } from "next/headers"
import "@arthen/ui/styles.css"
import "./app.css"

import type { Metadata } from "next"
import type { ReactNode } from "react"
import { CartProvider } from "@/components/cart/CartProvider"
import { SITE_URL } from "@/lib/env"
import { ogImageUrl } from "@/lib/media"
import { brandCase } from "@/lib/seo"
import { getSite } from "@/lib/site"
import { organizationLd, webSiteLd } from "@/lib/structured-data"

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite()
  // Lower case wherever it is a title, the way every other label in the shop
  // is set (see lib/seo). Everything that is not a title — the footer, the
  // JSON-LD, the share card's site name — keeps the name as the owner spelled it.
  const brand = brandCase(site.brandName)
  const title = brandCase(site.seo.title ?? site.brandName)
  // The card image went through `/dev-media/` — the local-dev path — so every
  // shared link in production asked the CDN for a file that is not there.
  const image = site.seo.ogImageKey ? ogImageUrl(site.seo.ogImageKey) : undefined
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: title, template: `%s — ${brand}` },
    description: site.seo.description ?? undefined,
    // Both the apex and www resolve to this Worker, so without a canonical
    // Google picks which of the two to show, and the pair split their signals.
    alternates: { canonical: "/" },
    openGraph: {
      siteName: site.brandName,
      title,
      description: site.seo.description ?? undefined,
      images: image ? [{ url: image, width: 1200, height: 630 }] : undefined,
      url: SITE_URL,
      type: "website",
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description: site.seo.description ?? undefined,
      images: image ? [image] : undefined,
    },
  }
}

/**
 * Root shell: fonts + cart context only. Page chrome (header/footer) lives in
 * the (site) route group so chrome-free routes like /lookbook can opt out.
 */
export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined
  const site = await getSite()
  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          href="/fonts/win95fa-latin-400-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <CartProvider>{children}</CartProvider>
        {/* Data, not script — the CSP allows ld+json for exactly this. */}
        <script
          nonce={nonce}
          type="application/ld+json"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD has no other injection point
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([organizationLd(site), webSiteLd(site)]),
          }}
        />
      </body>
    </html>
  )
}
