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

/**
 * The wordmark is the one thing in the chrome that does both: the plate
 * wipes in (CSS, shared with the nav) and the letters scramble back into
 * place — the brand glitching as you touch it.
 */
function Wordmark({ brandName }: { brandName: string }) {
  const ref = useScramble<HTMLSpanElement>(brandName, "hover")
  return (
    <Link href="/" className="sf-logo" data-hook="logo">
      <span ref={ref}>{brandName}</span>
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

          <Wordmark brandName={site.brandName} />

          <nav className="sf-nav" aria-label={copy.a11y.mainNav}>
            {site.nav.map((item) => (
              <Link key={item.href} href={item.href} className="sf-nav-link">
                {item.label}
              </Link>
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
