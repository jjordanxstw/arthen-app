"use client"

import type { SiteView } from "@arthen/contracts"
import { IconCart, IconClose, IconMenu, VisuallyHidden } from "@arthen/ui"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useRef, useState } from "react"
import { copy } from "@/copy"
import { allRooms, currentRoom, headerRooms } from "@/lib/rooms"
import { CartDrawer } from "../cart/CartDrawer"
import { useCart } from "../cart/CartProvider"
import { LegalNav } from "./LegalNav"
import { Panel } from "./Panel"
import { Colophon, LEGAL_LINKS } from "./SmallPrint"
import { SocialLinks } from "./SocialLinks"

const MENU_PANEL_ID = "sf-menu-panel"
/** The width at which the room rule is drawn and the burger has nothing left
 *  to hold. Kept in step with the media queries in app.css. */
const ROOMS_QUERY = "(min-width: 768px)"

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

/**
 * The masthead, and — below 768px, where the room rule is folded away — the
 * menu that carries everything the rule and the small print used to: the whole
 * floor plan, the policies, the handles and the colophon. The menu hangs from
 * the masthead rather than covering it, so the wordmark and the cart are still
 * there while it is open.
 *
 * `year` arrives as a prop because this is a client component: reading the
 * clock here would make the colophon a hydration mismatch waiting to happen.
 */
export function Header({ site, year }: { site: SiteView; year: number }) {
  const cart = useCart()
  const pathname = usePathname()
  const rooms = headerRooms(site.nav)
  const open = currentRoom(rooms, pathname)
  // The row is capped so it never wraps; the panel gives every room a line.
  const floor = allRooms(site.nav)
  const here = currentRoom(floor, pathname)

  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLButtonElement>(null)
  const closeMenu = () => setMenuOpen(false)

  return (
    <>
      <header className="sf-header" data-hook="header">
        <div className="sf-header-inner sf-container">
          <div className="sf-masthead">
            <Wordmark brandName={site.brandName} />
          </div>

          <div className="sf-header-actions">
            {/* The cart first, then the menu: the menu is the outermost
                control and sits at the very corner of the sheet. */}
            <button
              type="button"
              className="sf-icon-button sf-cart-button"
              aria-label={`${copy.nav.cart}${cart.count > 0 ? ` (${cart.count})` : ""}`}
              onClick={() => {
                closeMenu()
                cart.openDrawer()
              }}
            >
              <IconCart size={24} />
              {cart.count > 0 ? (
                <span className="sf-cart-count" aria-hidden="true">
                  {cart.count}
                </span>
              ) : null}
              <VisuallyHidden>{copy.nav.cart}</VisuallyHidden>
            </button>

            <button
              type="button"
              className="sf-icon-button sf-menu-toggle"
              ref={menuRef}
              aria-expanded={menuOpen}
              aria-controls={MENU_PANEL_ID}
              aria-label={menuOpen ? copy.nav.close : copy.nav.open}
              onClick={() => setMenuOpen((current) => !current)}
            >
              {menuOpen ? <IconClose size={24} /> : <IconMenu size={24} />}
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

        {/* Exactly one "Main navigation" exists at any width: CSS hides the
            rule below 768 and this panel at and above it, and display:none
            takes an element out of the accessibility tree entirely. */}
        <Panel
          id={MENU_PANEL_ID}
          variant="menu"
          open={menuOpen}
          onClose={closeMenu}
          triggerRef={menuRef}
          lockScroll
          closeAbove={ROOMS_QUERY}
        >
          <nav className="sf-menu-rooms" aria-label={copy.a11y.mainNav}>
            {floor.map((room, index) => (
              <Link
                key={room.href}
                href={room.href}
                className="sf-nav-link"
                aria-current={index === here ? "page" : undefined}
              >
                {room.label}
              </Link>
            ))}
          </nav>

          <div className="sf-menu-foot">
            {Object.values(site.socialLinks).some(Boolean) ? (
              <div className="sf-menu-socials">
                <SocialLinks links={site.socialLinks} idPrefix="menu" withHandles />
              </div>
            ) : null}
            {site.contact.email ? (
              <a className="sf-menu-contact" href={`mailto:${site.contact.email}`}>
                {site.contact.email}
              </a>
            ) : null}
            <LegalNav items={LEGAL_LINKS} ariaLabel={copy.footer.legalNav} />
            <Colophon brandName={site.brandName} year={year} />
          </div>
        </Panel>
      </header>

      <CartDrawer />
    </>
  )
}
