"use client"

import type { SiteView } from "@arthen/contracts"
import { Dialog } from "@arthen/ui"
import Link from "next/link"
import { copy } from "@/copy"

export function MobileMenu({
  site,
  open,
  onClose,
}: {
  site: SiteView
  open: boolean
  onClose: () => void
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={site.brandName}
      className="sf-mobile-menu"
      hideTitle
    >
      <nav aria-label={copy.a11y.mainNav} className="sf-mobile-nav">
        {site.nav.map((item) => (
          <Link key={item.href} href={item.href} className="sf-mobile-nav-link" onClick={onClose}>
            {item.label}
          </Link>
        ))}
        <Link href="/lookbook" className="sf-mobile-nav-link" onClick={onClose}>
          {copy.nav.lookbook}
        </Link>
        <Link href="/search" className="sf-mobile-nav-link" onClick={onClose}>
          {copy.nav.search}
        </Link>
        <Link href="/waitlist" className="sf-mobile-nav-link" onClick={onClose}>
          {copy.waitlist.title}
        </Link>
      </nav>
    </Dialog>
  )
}
