import type { ReactNode } from "react"
import { Footer } from "@/components/chrome/Footer"
import { Header } from "@/components/chrome/Header"
import { GrainOverlay } from "@/components/fx/GrainOverlay"
import { PageTransition } from "@/components/PageTransition"
import { copy } from "@/copy"
import { getDirectory } from "@/lib/directory"
import { getSite } from "@/lib/site"

/** Standard chrome: skip link, header, page transition, footer. */
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const [site, directory] = await Promise.all([getSite(), getDirectory()])
  return (
    <>
      <a className="sf-skip-link" href="#main">
        {copy.nav.skipToContent}
      </a>
      <Header site={site} directory={directory} />
      <main id="main" className="sf-main">
        <PageTransition>{children}</PageTransition>
      </main>
      <Footer site={site} />
      <GrainOverlay />
    </>
  )
}
