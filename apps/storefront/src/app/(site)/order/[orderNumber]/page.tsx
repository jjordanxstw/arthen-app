import { Badge } from "@arthen/ui"
import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { RevealObserver } from "@/components/fx/RevealObserver"
import { LookupForm } from "@/components/order/LookupForm"
import { StatusTimeline } from "@/components/order/StatusTimeline"
import { copy } from "@/copy"
import { fetchOrder } from "@/lib/api"
import { formatDate, formatDateTime, price } from "@/lib/format"
import { brandCase } from "@/lib/seo"

interface Props {
  params: Promise<{ orderNumber: string }>
  searchParams: Promise<{ email?: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { orderNumber } = await params
  // The number keeps the case it was issued in — see lib/seo.
  return { title: `${brandCase(copy.order.statusTitle)} ${orderNumber}`, robots: { index: false } }
}

export default async function OrderStatusPage({ params, searchParams }: Props) {
  const { orderNumber } = await params
  const { email } = await searchParams

  if (!email) {
    return (
      <div className="sf-container sf-page sf-page--narrow">
        <h1 className="sf-page-title">{copy.order.lookupTitle}</h1>
        <LookupForm initialNumber={orderNumber} />
      </div>
    )
  }

  const order = await fetchOrder(orderNumber, email)
  if (!order) {
    return (
      <div className="sf-container sf-page sf-page--narrow">
        <h1 className="sf-page-title">{copy.order.lookupTitle}</h1>
        <LookupForm initialNumber={orderNumber} notFoundError />
      </div>
    )
  }

  const terminalBad = ["expired", "cancelled", "refunded"].includes(order.status)
  const payable = order.status === "pending_payment" || order.status === "payment_submitted"

  return (
    <div
      className="sf-container sf-page sf-order"
      data-hook="order-status"
      data-status={order.status}
    >
      <header className="sf-order-header">
        <div>
          <h1 className="sf-page-title">{order.orderNumber}</h1>
          <p className="sf-order-meta">{formatDateTime(order.createdAt)}</p>
        </div>
        <Badge tone={terminalBad ? "danger" : order.status === "delivered" ? "success" : "neutral"}>
          {copy.order.statusLabel[order.status] ?? order.status}
        </Badge>
      </header>

      {/* The timeline's line of flowers draws itself in when it comes into
          view — the same reveal machinery the picture pages use, and the only
          reason this page needs an observer. */}
      {!terminalBad ? (
        <RevealObserver>
          <StatusTimeline
            status={order.status}
            sellingMode={order.sellingMode}
            history={order.history}
          />
        </RevealObserver>
      ) : null}

      {payable ? (
        <p className="sf-order-pay-cta">
          <Link
            href={`/pay/${order.orderNumber}?e=${encodeURIComponent(email)}`}
            className="ui-button ui-button--primary ui-button--base"
          >
            {copy.order.payNow}
          </Link>
        </p>
      ) : null}

      {order.status === "in_production" ? (
        <p className="sf-order-production" data-hook="production-note">
          {copy.order.productionNote}
          {order.estimatedShipDate
            ? ` ${copy.product.estimatedShip(formatDate(order.estimatedShipDate))}`
            : ""}
        </p>
      ) : null}

      <div className="sf-order-columns">
        <section aria-label={copy.order.items} className="sf-order-items">
          <h2 className="sf-section-subtitle">{copy.order.items}</h2>
          <ul className="sf-cart-lines">
            {order.items.map((item) => (
              <li className="sf-cart-line" key={`${item.sku}-${item.size}`}>
                {item.imageKey ? (
                  <Image
                    src={item.imageKey}
                    alt={item.productName}
                    width={96}
                    height={120}
                    sizes="96px"
                    className="sf-cart-line-image"
                  />
                ) : null}
                <div className="sf-cart-line-info">
                  <p className="sf-cart-line-name">{item.productName}</p>
                  <p className="sf-cart-line-meta">
                    {item.size}
                    {item.color ? ` · ${item.color}` : ""} ×{item.qty}
                  </p>
                </div>
                <p className="sf-cart-line-price">{price(item.unitPrice)}</p>
              </li>
            ))}
          </ul>
          <dl className="sf-summary-rows">
            <div className="sf-summary-row">
              <dt>{copy.cart.subtotal}</dt>
              <dd>{price(order.subtotal)}</dd>
            </div>
            <div className="sf-summary-row">
              <dt>{copy.cart.shipping}</dt>
              <dd>{price(order.shipping)}</dd>
            </div>
            <div className="sf-summary-row sf-summary-row--total">
              <dt>{copy.cart.total}</dt>
              <dd>{price(order.total)}</dd>
            </div>
          </dl>
        </section>

        <section aria-label={copy.order.deliveryAddress} className="sf-order-side">
          <h2 className="sf-section-subtitle">{copy.order.deliveryAddress}</h2>
          {/* The lookup API returns a privacy-reduced address by design. */}
          <address className="sf-order-address">
            {order.shippingAddress.recipient}
            <br />
            {order.shippingAddress.district}, {order.shippingAddress.province}{" "}
            {order.shippingAddress.postalCode}
            <br />
            {order.shippingAddress.phoneMasked}
          </address>

          {order.tracking ? (
            <div className="sf-order-tracking" data-hook="tracking">
              <h2 className="sf-section-subtitle">{copy.order.tracking}</h2>
              <p>
                {order.tracking.carrier} — {order.tracking.trackingNumber}
              </p>
              {order.tracking.trackingUrl ? (
                <a
                  href={order.tracking.trackingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="ui-button ui-button--secondary ui-button--sm"
                >
                  {copy.order.trackParcel}
                </a>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  )
}
