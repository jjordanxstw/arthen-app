import type { ReactNode } from "react"
import { Footer } from "@/components/chrome/Footer"
import { Header } from "@/components/chrome/Header"
import { Leaf } from "@/components/chrome/Leaf"
import { GrainOverlay } from "@/components/fx/GrainOverlay"
import { copy } from "@/copy"
import { getSite } from "@/lib/site"

/** The binding: skip link, masthead, the leaf that turns, the colophon. */
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const site = await getSite()
  return (
    <>
      <a className="sf-skip-link" href="#main">
        {copy.nav.skipToContent}
      </a>
      <Header site={site} />
      <Leaf>{children}</Leaf>
      <Footer site={site} />
      <GrainOverlay />
    </>
  )
}
