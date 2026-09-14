import type { ReactNode } from "react"
import { SmallPrint } from "@/components/chrome/SmallPrint"
import { GrainOverlay } from "@/components/fx/GrainOverlay"
import { copy } from "@/copy"
import { getSite } from "@/lib/site"

/**
 * Chrome-free, like /lookbook: no masthead, no room rule, no colophon, and
 * nothing to scroll. The cover holds one screen, and the way out of it is the
 * menu on that screen.
 */
export default async function CoverLayout({ children }: { children: ReactNode }) {
  const site = await getSite()
  return (
    <>
      <a className="sf-skip-link" href="#main">
        {copy.nav.skipToContent}
      </a>
      <main id="main" className="sf-cover" data-hook="cover">
        {children}
      </main>
      <SmallPrint site={site} bleed />
      <GrainOverlay />
    </>
  )
}
