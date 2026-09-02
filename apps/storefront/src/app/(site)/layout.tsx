import type { ReactNode } from "react"
import { Header } from "@/components/chrome/Header"
import { Leaf } from "@/components/chrome/Leaf"
import { SmallPrint } from "@/components/chrome/SmallPrint"
import { GrainOverlay } from "@/components/fx/GrainOverlay"
import { copy } from "@/copy"
import { getSite } from "@/lib/site"

/** The binding: skip link, masthead, the leaf that turns, the small print. */
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const site = await getSite()
  return (
    <>
      <a className="sf-skip-link" href="#main">
        {copy.nav.skipToContent}
      </a>
      {/* The clock is read here, on the server, so the menu's colophon cannot
          disagree with the small print's after hydration. */}
      <Header site={site} year={new Date().getFullYear()} />
      <Leaf>{children}</Leaf>
      <SmallPrint site={site} />
      <GrainOverlay />
    </>
  )
}
