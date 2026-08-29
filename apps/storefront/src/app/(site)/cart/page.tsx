"use client"

import { money } from "@arthen/core"
import { Button, IconMinus, IconPlus, IconTrash, Skeleton } from "@arthen/ui"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCart } from "@/components/cart/CartProvider"
import { EmptyState } from "@/components/shared/states"
import { copy } from "@/copy"
import { price } from "@/lib/format"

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
        <h1 className="sf-page-title">{copy.cart.title}</h1>
        <EmptyState title={copy.cart.empty} cta={copy.cart.emptyCta} href="/collections/all" />
      </div>
    )
  }

  const subtotal = money(cart.subtotalMinor, cart.currency)

  return (
    <div className="sf-container sf-page sf-cart" data-hook="cart-page">
      <h1 className="sf-page-title">{copy.cart.title}</h1>
      <div className="sf-cart-layout">
        <ul className="sf-cart-lines sf-cart-lines--page">
          {cart.items.map((item, index) => (
            <li className="sf-cart-line" key={item.variantId}>
              <span className="sf-cart-line-num" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              {item.imageKey ? (
                <Link href={`/products/${item.productSlug}`}>
                  <Image
                    src={item.imageKey}
                    alt={item.imageAlt}
                    width={120}
                    height={150}
                    sizes="120px"
                    className="sf-cart-line-image"
                  />
                </Link>
              ) : null}
              <div className="sf-cart-line-info">
                <p className="sf-cart-line-name">{item.productName}</p>
                <p className="sf-cart-line-meta">
                  {item.size}
                  {item.color ? ` · ${item.color}` : ""}
                </p>
                <div className="sf-qty">
                  <button
                    type="button"
                    className="sf-qty-button"
                    aria-label={copy.cart.decrease}
                    onClick={() => cart.setQty(item.variantId, item.qty - 1)}
                  >
                    <IconMinus size={14} />
                  </button>
                  <span className="sf-qty-value" aria-live="polite">
                    {item.qty}
                  </span>
                  <button
                    type="button"
                    className="sf-qty-button"
                    aria-label={copy.cart.increase}
                    onClick={() => cart.setQty(item.variantId, item.qty + 1)}
                  >
                    <IconPlus size={14} />
                  </button>
                </div>
              </div>
              <div className="sf-cart-line-side">
                <p className="sf-cart-line-price">
                  {price(money(item.unitPrice.amountMinor * item.qty, item.unitPrice.currency))}
                </p>
                <button
                  type="button"
                  className="sf-icon-button"
                  aria-label={`${copy.cart.remove} ${item.productName} ${item.size}`}
                  onClick={() => cart.removeItem(item.variantId)}
                >
                  <IconTrash size={18} />
                </button>
              </div>
            </li>
          ))}
        </ul>

        <aside className="sf-summary" aria-label={copy.checkout.summary} data-hook="cart-summary">
          <h2 className="sf-summary-title">{copy.checkout.summary}</h2>
          <dl className="sf-summary-rows">
            <div className="sf-summary-row">
              <dt>{copy.cart.subtotal}</dt>
              <dd>{price(subtotal)}</dd>
            </div>
            <div className="sf-summary-row sf-summary-row--muted">
              <dt>{copy.cart.shipping}</dt>
              <dd>{copy.cart.shippingNote}</dd>
            </div>
          </dl>
          <Button className="sf-summary-cta" onClick={() => router.push("/checkout")}>
            {copy.cart.checkout}
          </Button>
          <Link href="/collections/all" className="sf-text-link">
            {copy.cart.continueShopping}
          </Link>
        </aside>
      </div>
    </div>
  )
}
