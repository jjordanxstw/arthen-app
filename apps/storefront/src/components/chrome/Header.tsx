"use client"

import type { SiteView } from "@arthen/contracts"
import { IconCart, IconSearch, VisuallyHidden } from "@arthen/ui"
import Link from "next/link"
import { useEffect, useState } from "react"
import { useScramble } from "@/components/fx/useScramble"
import { copy } from "@/copy"
import { type DirectoryWing, headerRooms } from "@/lib/directory"
import { CartDrawer } from "../cart/CartDrawer"
import { useCart } from "../cart/CartProvider"
import { SiteDirectory } from "./SiteDirectory"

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

export function Header({ site, directory }: { site: SiteView; directory: DirectoryWing[] }) {
  const cart = useCart()
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const rooms = headerRooms(site.nav)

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
          <div className="sf-masthead">
            <Wordmark brandName={site.brandName} />
            <span className="sf-institution">{copy.museum.institution}</span>
          </div>

          <div className="sf-header-actions">
            <button
              type="button"
              className="sf-directory-trigger"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              {copy.museum.directory}
            </button>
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

        {/* Rooms are numbered the way a gallery numbers its walls, and given
            their own rule under the masthead so the whole floor fits on one
            line instead of crowding the wordmark. */}
        <div className="sf-rooms">
          <nav className="sf-nav sf-container" aria-label={copy.a11y.mainNav}>
            {rooms.map((room, index) => (
              <Link key={room.href} href={room.href} className="sf-nav-link">
                <span className="sf-nav-index" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                {room.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <SiteDirectory
        wings={directory}
        institution={`${site.brandName} — ${copy.museum.institution}`}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      />
      <CartDrawer />
    </>
  )
}
