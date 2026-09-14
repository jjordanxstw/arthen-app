"use client"

import type { SiteView } from "@arthen/contracts"
import { money } from "@arthen/core"
import {
  IconClose,
  IconMenu,
  IconWindowClose,
  IconWindowMaximise,
  IconWindowMinimise,
  Listbox,
} from "@arthen/ui"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useRef, useState } from "react"
import { copy } from "@/copy"
import { price } from "@/lib/format"
import { allRooms, currentRoom, headerRooms } from "@/lib/rooms"
import { useCart } from "../cart/CartProvider"
import { LegalNav } from "./LegalNav"
import { Panel } from "./Panel"
import { Colophon, LEGAL_LINKS } from "./SmallPrint"
import { SocialLinks } from "./SocialLinks"

const MENU_PANEL_ID = "sf-menu-panel"
const CURRENCY_LABEL_ID = "sf-currency-label"
/** The width at which the burger has nothing left to hold: the rooms are back
 *  on the rule from 768, but the policies and the colophon only leave the
 *  panel at 1024, where the fixed strip takes them. In step with app.css. */
const ROOMS_QUERY = "(min-width: 1024px)"

/**
 * The brush mark, standing in for the name — and the slab itself is the link,
 * not just the mark inside it. The whole white plate is the way back to the
 * cover, so a click anywhere on it lands rather than falling on the ground
 * beside a small image. The link carries the accessible name so the image
 * itself stays decorative and nothing is announced twice.
 */
function Wordmark({ brandName }: { brandName: string }) {
  return (
    <Link
      href="/"
      className="sf-slab--fill sf-masthead sf-logo"
      data-hook="logo"
      aria-label={brandName}
    >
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
 * The chrome names itself the way an application window does: the slab's top
 * row is a white caption bar, the file it has open set at its left and the
 * three window controls hard against its right edge. It is INSIDE the frame rather
 * than above it, so the slab reads as one application window with its own
 * title — which is also why it hugs the frame on three sides instead of
 * keeping the inset every other row of the slab keeps.
 *
 * The controls are real buttons with nothing behind them yet: what a click
 * should do is still open. They are built as buttons rather than drawn as
 * decoration so that arming them later is a handler, not a rewrite.
 *
 * All three of a window's controls are here, and their glyphs are pixel art —
 * an 8x8 grid of whole cells rather than the hairline pen the rest of the site
 * draws with. It is the one quotation of an old desktop the chrome makes, and
 * it only reads as one at full weight.
 */
function TitleBar() {
  return (
    <div className="sf-titlebar sf-slab--fill" data-hook="titlebar">
      <span className="sf-titlebar-name">{copy.nav.windowTitle}</span>
      <span className="sf-titlebar-buttons">
        <button type="button" className="sf-titlebar-button" aria-label={copy.a11y.minimise}>
          <IconWindowMinimise size={16} />
        </button>
        <button type="button" className="sf-titlebar-button" aria-label={copy.a11y.maximise}>
          <IconWindowMaximise size={16} />
        </button>
        <button type="button" className="sf-titlebar-button" aria-label={copy.a11y.closeWindow}>
          <IconWindowClose size={16} />
        </button>
      </span>
    </div>
  )
}

/**
 * The chrome, as a set of slabs: the mark in one, the cart in another, the
 * rooms in a third. They are white plates on a black page — the only light
 * surfaces in the chrome — laid out on the sheet's measure so a slab's edge
 * falls on the first and last picture's edge. The shop bar below is untouched;
 * it belongs to the sheet rather than to the header.
 *
 * Below 768px the room slab folds into the menu panel, which carries what the
 * rooms and the small print used to: the whole floor plan, the policies, the
 * handles and the colophon. The menu hangs from the masthead rather than
 * covering it, so the mark and the cart are still there while it is open.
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
    <header className="sf-header" data-hook="header">
      <div className="sf-header-inner">
        <Wordmark brandName={site.brandName} />

        {/* The window: its own name along the top, and one row under it
              holding everything the chrome does — the floor plan from the
              front of that row, the cart and the currency from the end. */}
        <div className="sf-slab--frame sf-slab--cart">
          <TitleBar />

          <div className="sf-slab-foot">
            {/* The floor plan reads from the front of the row; below the
                  collapse CSS folds it away and the burger stands in. */}
            <nav className="sf-nav" aria-label={copy.a11y.mainNav}>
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

            {/* What the cart holds now reads beside the control that prices
                  it: the count, the total and the code are one statement, and
                  holding them apart on a row of their own was the only reason
                  the slab needed two rows of controls.

                  The cart is a room, not a drawer: it leads to the page that
                  opens the checkout flow rather than sliding a panel over the
                  one you are on. */}
            <div className="sf-slab-tail">
              <Link href="/cart" className="sf-slab-action" onClick={closeMenu}>
                {copy.cart.title}
              </Link>
              <span className="sf-slab-meta">
                {copy.cart.items(cart.count)} · {price(money(cart.subtotalMinor, cart.currency))}
              </span>
              {/* The same fact, cut to what a phone's window can hold. Only
                    ever one of the two is in the document at a width, so
                    nothing is announced twice. */}
              <span className="sf-slab-count">{copy.cart.count(cart.count)}</span>

              {/* One currency ships, so the list holds one code. It is a real
                    control rather than a label because the second currency is
                    a data change, not a redesign. */}
              <span className="ui-visually-hidden" id={CURRENCY_LABEL_ID}>
                {copy.nav.currency}
              </span>
              <Listbox
                id="header-currency"
                className="sf-slab-currency"
                labelledBy={CURRENCY_LABEL_ID}
                value={cart.currency}
                options={[{ value: cart.currency, label: cart.currency }]}
                onChange={() => {}}
              />
            </div>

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
  )
}
