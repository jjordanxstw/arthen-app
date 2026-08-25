import "@arthen/ui/tokens.css"
import "@arthen/ui/styles.css"
import "./app.css"

import type { Metadata } from "next"
import type { ReactNode } from "react"
import { CartProvider } from "@/components/cart/CartProvider"
import { Footer } from "@/components/chrome/Footer"
import { Header } from "@/components/chrome/Header"
import { PageTransition } from "@/components/PageTransition"
import { copy } from "@/copy"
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

export default async function RootLayout({ children }: { children: ReactNode }) {
  const site = await getSite()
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
        <link
          rel="preload"
          href="/fonts/jetbrains-mono-latin-wght-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <CartProvider>
          <a className="sf-skip-link" href="#main">
            {copy.nav.skipToContent}
          </a>
          <Header site={site} />
          <main id="main" className="sf-main">
            <PageTransition>{children}</PageTransition>
          </main>
          <Footer site={site} />
        </CartProvider>
      </body>
    </html>
  )
}
