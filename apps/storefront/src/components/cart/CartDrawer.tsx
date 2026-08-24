"use client"

import { money } from "@arthen/core"
import { Button, Drawer, IconMinus, IconPlus, IconTrash } from "@arthen/ui"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { copy } from "@/copy"
import { price } from "@/lib/format"
import { useCart } from "./CartProvider"

export function CartDrawer() {
  const cart = useCart()
  const router = useRouter()

  return (
    <Drawer
      open={cart.isOpen}
      onClose={cart.closeDrawer}
      title={copy.cart.title}
      className="sf-cart-drawer"
    >
      {cart.items.length === 0 ? (
        <div className="sf-empty" data-hook="cart-empty">
          <p>{copy.cart.empty}</p>
          <Button variant="secondary" onClick={cart.closeDrawer}>
            {copy.cart.emptyCta}
          </Button>
        </div>
      ) : (
        <div className="sf-cart-drawer-body">
          <ul className="sf-cart-lines">
            {cart.items.map((item) => (
              <li className="sf-cart-line" key={item.variantId}>
                {item.imageKey ? (
                  <Link href={`/products/${item.productSlug}`} onClick={cart.closeDrawer}>
                    <Image
                      src={item.imageKey}
                      alt={item.imageAlt}
                      width={96}
                      height={120}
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
                  <p className="sf-cart-line-price">{price(item.unitPrice)}</p>
                  <div className="sf-qty" data-hook="qty-stepper">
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
                <button
                  type="button"
                  className="sf-icon-button"
                  aria-label={`${copy.cart.remove} ${item.productName} ${item.size}`}
                  onClick={() => cart.removeItem(item.variantId)}
                >
                  <IconTrash size={18} />
                </button>
              </li>
            ))}
          </ul>
          <div className="sf-cart-drawer-footer">
            <div className="sf-cart-subtotal">
              <span>{copy.cart.subtotal}</span>
              <span>{price(money(cart.subtotalMinor, cart.currency))}</span>
            </div>
            <Button
              onClick={() => {
                cart.closeDrawer()
                router.push("/checkout")
              }}
            >
              {copy.cart.checkout}
            </Button>
            <Link href="/cart" className="sf-text-link" onClick={cart.closeDrawer}>
              {copy.cart.title} →
            </Link>
          </div>
        </div>
      )}
    </Drawer>
  )
}
