"use client"

import { money } from "@arthen/core"
import { Button, IconMinus, IconPlus, Skeleton } from "@arthen/ui"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCart } from "@/components/cart/CartProvider"
import { EmptyState } from "@/components/shared/states"
import { copy } from "@/copy"
import { price } from "@/lib/format"

/**
 * Step one of the checkout: the whole order on one page, printed as a receipt.
 *
 * The ledger is the only white surface on the route — the same inversion the
 * masthead slab uses — because this is the one screen that has to be read like
 * paper rather than looked at like a picture. Everything outside it (the
 * title, the way on) stays on the black page, so the sheet reads as a document
 * laid on the table rather than as a panel bolted to the layout.
 *
 * Nothing here opens over anything: the cart used to be a drawer, and the flow
 * is now three plain pages — this one, the details form, then the QR.
 */
export default function CartPage() {
  const cart = useCart()
  const router = useRouter()

  if (!cart.hydrated) {
    return (
      <div className="sf-container sf-page" aria-busy="true">
        <Skeleton width="8rem" height="2.5rem" />
        <Skeleton height="8rem" />
      </div>
    )
  }

  if (cart.items.length === 0) {
    return (
      <div className="sf-container sf-page">
        <h1 className="sf-page-title sf-cart-title">{copy.cart.pageTitle}</h1>
        <EmptyState title={copy.cart.empty} cta={copy.cart.emptyCta} href="/collections/all" />
      </div>
    )
  }

  const subtotal = money(cart.subtotalMinor, cart.currency)

  return (
    <div className="sf-container sf-page sf-cart" data-hook="cart-page">
      <h1 className="sf-page-title sf-cart-title">{copy.cart.pageTitle}</h1>

      <div className="sf-ledger" data-hook="cart-summary">
        {/* Column heads, not a table: every line below is a grid of the same
            three tracks, and a real <table> would have to fight the wrap on a
            phone rather than reflow into it. */}
        <div className="sf-ledger-head">
          <span>{copy.cart.columnProduct}</span>
          <span>{copy.cart.columnTotal}</span>
        </div>

        <ul className="sf-ledger-lines">
          {cart.items.map((item) => (
            <li className="sf-ledger-line" key={item.variantId}>
              <Link href={`/products/${item.productSlug}`} className="sf-ledger-line-thumb">
                {item.imageKey ? (
                  <Image
                    src={item.imageKey}
                    alt={item.imageAlt}
                    width={120}
                    height={150}
                    sizes="120px"
                    className="sf-ledger-line-image"
                  />
                ) : null}
              </Link>

              <div className="sf-ledger-line-info">
                <Link href={`/products/${item.productSlug}`} className="sf-ledger-line-name">
                  {item.productName}
                </Link>
                <p className="sf-ledger-line-meta">
                  {copy.product.size}: {item.size}
                  {item.color ? ` · ${item.color}` : ""}
                </p>
              </div>

              <p className="sf-ledger-line-total">
                {price(money(item.unitPrice.amountMinor * item.qty, item.unitPrice.currency))}
              </p>

              <div className="sf-ledger-line-controls">
                <div className="sf-ledger-qty" data-hook="qty-stepper">
                  <button
                    type="button"
                    className="sf-ledger-qty-button"
                    aria-label={copy.cart.decrease}
                    onClick={() => cart.setQty(item.variantId, item.qty - 1)}
                  >
                    <IconMinus size={14} />
                  </button>
                  <span className="sf-ledger-qty-value" aria-live="polite">
                    {item.qty}x
                  </span>
                  <button
                    type="button"
                    className="sf-ledger-qty-button"
                    aria-label={copy.cart.increase}
                    onClick={() => cart.setQty(item.variantId, item.qty + 1)}
                  >
                    <IconPlus size={14} />
                  </button>
                </div>
                <button
                  type="button"
                  className="sf-ledger-remove"
                  aria-label={`${copy.cart.remove} ${item.productName} ${item.size}`}
                  onClick={() => cart.removeItem(item.variantId)}
                >
                  {copy.cart.remove}
                </button>
              </div>
            </li>
          ))}
        </ul>

        <div className="sf-ledger-foot">
          <p className="sf-ledger-note">
            {copy.cart.taxNote}{" "}
            <Link href="/pages/shipping-policy" className="sf-ledger-note-link">
              {copy.cart.shippingLink}
            </Link>{" "}
            {copy.cart.shippingCalc}
          </p>
          <p className="sf-ledger-total">
            <span>{copy.cart.subtotal}</span>
            <span className="sf-ledger-total-figure">{price(subtotal)}</span>
          </p>
        </div>
      </div>

      {/* The way on sits under the sheet, on the page's own ground — the
          receipt says what is owed, the page says what happens next. */}
      <div className="sf-cart-actions">
        <Link href="/collections/all" className="sf-text-link">
          {copy.cart.continueShopping}
        </Link>
        <Button className="sf-cart-checkout" onClick={() => router.push("/checkout")}>
          {copy.cart.checkout}
        </Button>
      </div>
    </div>
  )
}
