"use client"

import type { SiteView } from "@arthen/contracts"
import { IconCart, IconSearch, VisuallyHidden } from "@arthen/ui"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { copy } from "@/copy"
import { currentRoom, headerRooms } from "@/lib/rooms"
import { CartDrawer } from "../cart/CartDrawer"
import { useCart } from "../cart/CartProvider"

/**
 * The brush mark, standing in for the name. The link carries the accessible
 * name so the image itself stays decorative and nothing is announced twice.
 */
function Wordmark({ brandName }: { brandName: string }) {
  return (
    <Link href="/" className="sf-logo" data-hook="logo" aria-label={brandName}>
      {/* unoptimized on purpose: the project loader treats every src as an
          R2 object key for product photography, and this is a fixed static
          asset that ships with the app. */}
      <Image
        src="/logos/arthen-mark.png"
        alt=""
        width={842}
        height={209}
        unoptimized
        priority
        className="sf-logo-mark"
      />
    </Link>
  )
}

export function Header({ site }: { site: SiteView }) {
  const cart = useCart()
  const pathname = usePathname()
  const rooms = headerRooms(site.nav)
  const open = currentRoom(rooms, pathname)

  return (
    <>
      <header className="sf-header" data-hook="header">
        <div className="sf-header-inner sf-container">
          <div className="sf-masthead">
            <Wordmark brandName={site.brandName} />
          </div>

          <div className="sf-header-actions">
            <Link href="/search" className="sf-icon-button" aria-label={copy.nav.search}>
              <IconSearch size={24} />
            </Link>
            <button
              type="button"
              className="sf-icon-button sf-cart-button"
              aria-label={`${copy.nav.cart}${cart.count > 0 ? ` (${cart.count})` : ""}`}
              onClick={cart.openDrawer}
            >
              <IconCart size={24} />
              {cart.count > 0 ? (
                <span className="sf-cart-count" aria-hidden="true">
                  {cart.count}
                </span>
              ) : null}
              <VisuallyHidden>{copy.nav.cart}</VisuallyHidden>
            </button>
          </div>
        </div>

        {/* The rooms get their own rule under the masthead so the whole floor
            fits on one line instead of crowding the wordmark. */}
        <div className="sf-rooms">
          <nav className="sf-nav sf-container" aria-label={copy.a11y.mainNav}>
            {rooms.map((room, index) => (
              <Link
                key={room.href}
                href={room.href}
                className="sf-nav-link"
                aria-current={index === open ? "page" : undefined}
              >
                {room.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <CartDrawer />
    </>
  )
}
