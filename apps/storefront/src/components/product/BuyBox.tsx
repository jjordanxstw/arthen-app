"use client"

import type { ProductDetail, VariantView } from "@arthen/contracts"
import { Accordion, Button, IconMinus, IconPlus } from "@arthen/ui"
import Link from "next/link"
import { useEffect, useState } from "react"
import { useCart } from "@/components/cart/CartProvider"
import { ScrambleText } from "@/components/fx/ScrambleText"
import { Markdown } from "@/components/shared/Markdown"
import { copy } from "@/copy"
import { clientFetchAvailability } from "@/lib/client-api"
import { formatDate, price } from "@/lib/format"

/**
 * Sticky buy column (spec §11.3): price, size selector with sold-out strike
 * and live "only N left", quantity, add to cart, pre-order notice, accordions.
 */
export function BuyBox({ product }: { product: ProductDetail }) {
  const cart = useCart()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [qty, setQty] = useState(1)
  const [sizeError, setSizeError] = useState(false)
  const [added, setAdded] = useState(false)
  const [live, setLive] = useState<
    Record<string, { available: number | null; isSoldOut: boolean }>
  >({})

  // Refresh availability on mount so "only N left" and sold-out states are live.
  useEffect(() => {
    let cancelled = false
    Promise.all(
      product.variants.map(async (variant) => {
        const availability = await clientFetchAvailability(variant.id)
        return [variant.id, availability] as const
      }),
    ).then((entries) => {
      if (cancelled) return
      const next: typeof live = {}
      for (const [id, availability] of entries) {
        if (availability) {
          next[id] = { available: availability.available, isSoldOut: availability.isSoldOut }
        }
      }
      setLive(next)
    })
    return () => {
      cancelled = true
    }
  }, [product.variants])

  const availabilityOf = (variant: VariantView) => live[variant.id] ?? variant
  const selected = product.variants.find((v) => v.id === selectedId) ?? null
  const preorderClosed = product.preorder !== null && !product.preorder.isOpen
  const allSoldOut = product.variants.every((v) => availabilityOf(v).isSoldOut)

  const addToCart = () => {
    if (!selected) {
      setSizeError(true)
      return
    }
    const primary = product.images[0]
    cart.addItem({
      variantId: selected.id,
      productSlug: product.slug,
      productName: product.name,
      size: selected.size,
      color: selected.color,
      unitPrice: selected.price,
      imageKey: primary?.key ?? null,
      imageAlt: primary?.alt ?? product.name,
      qty,
    })
    setAdded(true)
    setTimeout(() => setAdded(false), 2000)
  }

  return (
    <div className="sf-buybox" data-hook="buybox" data-lenis-prevent>
      <p className="sf-spec-line" aria-hidden="true">
        <span>{copy.product.specNo(product.slug)}</span>
        <span>{product.preorder ? copy.product.specPreorder : copy.product.specStocked}</span>
      </p>
      <h1 className="sf-buybox-name">
        <ScrambleText text={product.name} />
      </h1>
      {product.subtitle ? <p className="sf-buybox-subtitle">{product.subtitle}</p> : null}
      <p className="sf-buybox-price">
        {product.compareAt ? <s className="sf-card-compare">{price(product.compareAt)}</s> : null}
        <span>{price(product.price)}</span>
      </p>

      <fieldset className="sf-sizes" data-hook="size-selector">
        <legend className="sf-sizes-legend">
          {copy.product.size}
          {sizeError ? (
            <span className="sf-form-error" role="alert">
              {" "}
              — {copy.product.selectSize}
            </span>
          ) : null}
        </legend>
        <div className="sf-sizes-row">
          {product.variants.map((variant) => {
            const availability = availabilityOf(variant)
            const soldOut = availability.isSoldOut
            return (
              <label
                key={variant.id}
                className="sf-size"
                data-selected={variant.id === selectedId || undefined}
                data-sold-out={soldOut || undefined}
              >
                <input
                  type="radio"
                  name="size"
                  value={variant.id}
                  disabled={soldOut || preorderClosed}
                  checked={variant.id === selectedId}
                  onChange={() => {
                    setSelectedId(variant.id)
                    setSizeError(false)
                    setQty(1)
                  }}
                  className="ui-visually-hidden"
                />
                <span className="sf-size-label">{variant.size}</span>
              </label>
            )
          })}
        </div>
        {selected ? <LowStockNote variant={selected} availabilityOf={availabilityOf} /> : null}
      </fieldset>

      <div className="sf-buybox-qty">
        <span className="sf-field-inline-label" id="qty-label">
          {copy.product.quantity}
        </span>
        <fieldset className="sf-qty" aria-labelledby="qty-label">
          <button
            type="button"
            className="sf-qty-button"
            aria-label={copy.cart.decrease}
            onClick={() => setQty((q) => Math.max(1, q - 1))}
          >
            <IconMinus size={14} />
          </button>
          <span className="sf-qty-value" aria-live="polite">
            {qty}
          </span>
          <button
            type="button"
            className="sf-qty-button"
            aria-label={copy.cart.increase}
            onClick={() => setQty((q) => Math.min(10, q + 1))}
          >
            <IconPlus size={14} />
          </button>
        </fieldset>
      </div>

      <Button
        className="sf-buybox-add"
        onClick={addToCart}
        disabled={preorderClosed || allSoldOut}
        data-hook="add-to-cart"
      >
        {preorderClosed
          ? copy.product.preorderClosed
          : allSoldOut
            ? copy.product.soldOut
            : added
              ? copy.product.added
              : copy.product.addToCart}
      </Button>

      {allSoldOut && !preorderClosed ? (
        <p className="sf-buybox-waitlist">
          <Link href="/waitlist" className="sf-text-link">
            {copy.waitlist.title} →
          </Link>
        </p>
      ) : null}

      {product.preorder ? (
        <div className="sf-preorder-note" data-hook="preorder-notice">
          <p>{copy.product.preorderNotice}</p>
          {product.preorder.estimatedShipDate ? (
            <p>{copy.product.estimatedShip(formatDate(product.preorder.estimatedShipDate))}</p>
          ) : null}
          {product.preorder.minQuantity ? (
            <MoqProgress
              claimed={product.preorder.totalClaimed}
              min={product.preorder.minQuantity}
            />
          ) : null}
        </div>
      ) : null}

      <Accordion
        className="sf-buybox-accordion"
        items={[
          {
            id: "description",
            title: copy.product.accordionDescription,
            content: <Markdown source={product.description} className="sf-prose sf-prose--sm" />,
          },
          ...(product.material || product.careInstructions
            ? [
                {
                  id: "materials",
                  title: copy.product.accordionMaterials,
                  content: (
                    <div className="sf-prose sf-prose--sm">
                      {product.material ? <p>{product.material}</p> : null}
                      {product.careInstructions ? <p>{product.careInstructions}</p> : null}
                    </div>
                  ),
                },
              ]
            : []),
          ...(product.sizeChart
            ? [
                {
                  id: "size-guide",
                  title: copy.product.accordionSizeGuide,
                  content: <p>{product.sizeChart.note ?? copy.product.sizeChartTitle}</p>,
                },
              ]
            : []),
          {
            id: "shipping",
            title: copy.product.accordionShipping,
            content: <p>{copy.product.shippingBlurb}</p>,
          },
        ]}
      />
    </div>
  )
}

function LowStockNote({
  variant,
  availabilityOf,
}: {
  variant: VariantView
  availabilityOf: (v: VariantView) => { available: number | null; isSoldOut: boolean }
}) {
  const { available } = availabilityOf(variant)
  if (available === null || available >= 5 || available <= 0) return null
  return (
    <p className="sf-size-low" role="status" data-hook="low-stock">
      {copy.product.leftInStock(available)}
    </p>
  )
}

function MoqProgress({ claimed, min }: { claimed: number; min: number }) {
  const percent = Math.min(100, Math.round((claimed / min) * 100))
  return (
    <div className="sf-moq" data-hook="moq-progress">
      <p className="sf-moq-line">{copy.product.moqProgress(claimed, min)}</p>
      <div
        className="sf-moq-bar"
        role="progressbar"
        aria-valuenow={claimed}
        aria-valuemin={0}
        aria-valuemax={min}
      >
        <span className="sf-moq-fill" style={{ width: `${percent}%` }} />
      </div>
      <p className="sf-moq-explainer">{copy.product.moqExplainer}</p>
    </div>
  )
}
