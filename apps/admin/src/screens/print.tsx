import type { AdminOrderDetail } from "@arthen/contracts"
import { useQueries } from "@tanstack/react-query"
import { useSearch } from "@tanstack/react-router"
import { Printer } from "lucide-react"
import { useEffect } from "react"
import { Button, Skeleton } from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { formatDate, price } from "@/lib/format"

/**
 * Packing slips, one per page.
 *
 * Opened from the orders table with the selected ids; the print stylesheet in
 * app.css hides the chrome and breaks between slips. Prints itself once the
 * data is in, which is what a "print selected" button should do.
 */
export function PrintScreen() {
  const { ids } = useSearch({ from: "/orders/print" })
  const orderIds = ids.split(",").filter(Boolean)

  const queries = useQueries({
    queries: orderIds.map((id) => ({
      queryKey: ["order", id],
      queryFn: () => api.get<AdminOrderDetail>(`/v1/admin/orders/${id}`),
    })),
  })
  const ready = queries.every((q) => q.data)

  useEffect(() => {
    if (ready && orderIds.length > 0) {
      const timer = setTimeout(() => window.print(), 400)
      return () => clearTimeout(timer)
    }
  }, [ready, orderIds.length])

  if (orderIds.length === 0) return <p className="muted">{copy.print.nothing}</p>

  return (
    <div className="print" data-hook="print">
      <div className="print__toolbar">
        <span className="muted">{copy.print.count(orderIds.length)}</span>
        <Button size="sm" onClick={() => window.print()}>
          <Printer />
          {copy.print.print}
        </Button>
      </div>
      {queries.map((q, i) =>
        q.data ? (
          <PackingSlip key={q.data.id} order={q.data} />
        ) : (
          <Skeleton key={orderIds[i]} height="20rem" />
        ),
      )}
    </div>
  )
}

function PackingSlip({ order }: { order: AdminOrderDetail }) {
  const a = order.shippingAddress
  return (
    <article className="slip-page">
      <header className="slip-page__head">
        <span className="slip-page__brand">{copy.appName.replace(" Admin", "")}</span>
        <span className="mono">{order.orderNumber}</span>
        <span className="muted">{formatDate(order.createdAt)}</span>
      </header>

      <section className="slip-page__to">
        <h2>{copy.print.shipTo}</h2>
        <address>
          <strong>{a.recipient}</strong>
          <br />
          {a.line1}
          {a.line2 ? (
            <>
              <br />
              {a.line2}
            </>
          ) : null}
          <br />
          {a.subdistrict}, {a.district}
          <br />
          {a.province} {a.postalCode}
          <br />
          {a.phone}
        </address>
      </section>

      <table className="slip-page__items">
        <thead>
          <tr>
            <th>{copy.print.item}</th>
            <th>{copy.print.sku}</th>
            <th className="num">{copy.print.qty}</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => (
            <tr key={`${item.sku}-${item.size}`}>
              <td>
                {item.productName} · {item.size}
                {item.color ? ` · ${item.color}` : ""}
              </td>
              <td className="mono">{item.sku}</td>
              <td className="num">{item.qty}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <footer className="slip-page__foot">
        <span>
          {copy.print.total} <strong className="num">{price(order.total)}</strong>
        </span>
        {order.note ? (
          <span className="muted">
            {copy.orders.customerNote}: “{order.note}”
          </span>
        ) : null}
      </footer>
    </article>
  )
}
