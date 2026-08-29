"use client"

import type { SiteView } from "@arthen/contracts"
import { IconCart, IconMenu, IconSearch, VisuallyHidden } from "@arthen/ui"
import Link from "next/link"
import { useEffect, useState } from "react"
import { useScramble } from "@/components/fx/useScramble"
import { copy } from "@/copy"
import { CartDrawer } from "../cart/CartDrawer"
import { useCart } from "../cart/CartProvider"
import { MobileMenu } from "./MobileMenu"

/** A nav link that dissolves into glyph noise under the pointer. */
function NavLink({ href, label }: { href: string; label: string }) {
  const ref = useScramble<HTMLAnchorElement>(label, "hover")
  return (
    <Link ref={ref} href={href} className="sf-nav-link">
      {label}
    </Link>
  )
}

export function Header({ site }: { site: SiteView }) {
  const cart = useCart()
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  return (
    <>
      <header className="sf-header" data-scrolled={scrolled || undefined} data-hook="header">
        <div className="sf-header-inner sf-container">
          <button
            type="button"
            className="sf-icon-button sf-header-burger"
            aria-label={copy.nav.open}
            onClick={() => setMenuOpen(true)}
          >
            <IconMenu />
          </button>

          <Link href="/" className="sf-logo" data-hook="logo">
            {site.brandName}
          </Link>

          <nav className="sf-nav" aria-label={copy.a11y.mainNav}>
            {site.nav.map((item) => (
              <NavLink key={item.href} href={item.href} label={item.label} />
            ))}
          </nav>

          <div className="sf-header-actions">
            <Link href="/search" className="sf-icon-button" aria-label={copy.nav.search}>
              <IconSearch />
            </Link>
            <button
              type="button"
              className="sf-icon-button sf-cart-button"
              aria-label={`${copy.nav.cart}${cart.count > 0 ? ` (${cart.count})` : ""}`}
              onClick={cart.openDrawer}
            >
              <IconCart />
              {cart.count > 0 ? (
                <span className="sf-cart-count" aria-hidden="true">
                  {cart.count}
                </span>
              ) : null}
              <VisuallyHidden>{copy.nav.cart}</VisuallyHidden>
            </button>
          </div>
        </div>
      </header>

      <MobileMenu site={site} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <CartDrawer />
    </>
  )
}
