import type { AdminOrderDetail, AdminOrderRow } from "@arthen/contracts"
import {
  Badge,
  Button,
  Dialog,
  Drawer,
  Field,
  Input,
  Select,
  Skeleton,
  Textarea,
  toast,
} from "@arthen/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { LoadError, Pagination, ScreenHeader } from "@/components/shared"
import { copy } from "@/copy"
import { api, downloadCsv, fetchBlobUrl } from "@/lib/api"
import { formatDateTime, price } from "@/lib/format"
import type { OrdersSearch } from "@/router"

const STATUSES = [
  "pending_payment",
  "payment_submitted",
  "confirmed",
  "in_production",
  "packing",
  "shipped",
  "delivered",
  "expired",
  "cancelled",
  "refunded",
]

const statusTone = (status: string): "neutral" | "success" | "danger" | "warn" =>
  status === "payment_submitted"
    ? "warn"
    : ["expired", "cancelled", "refunded"].includes(status)
      ? "danger"
      : ["confirmed", "in_production", "packing", "shipped", "delivered"].includes(status)
        ? "success"
        : "neutral"

interface OrderList {
  items: AdminOrderRow[]
  total: number
  page: number
  pageSize: number
}

export function OrdersScreen() {
  const search = useSearch({ from: "/orders" })
  const navigate = useNavigate({ from: "/orders" })

  const setSearch = (patch: Partial<OrdersSearch>) =>
    navigate({ search: (current) => ({ ...current, page: 1, ...patch }) })

  const query = new URLSearchParams()
  for (const key of ["status", "q", "from", "to"] as const) {
    const value = search[key]
    if (value) query.set(key, value)
  }
  query.set("page", String(search.page))

  const orders = useQuery({
    queryKey: ["orders", query.toString()],
    queryFn: () => api.get<OrderList>(`/v1/admin/orders?${query}`),
  })

  return (
    <div className="adm-screen" data-hook="orders">
      <ScreenHeader title={copy.orders.title}>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => downloadCsv("/v1/admin/export/orders.csv", "orders.csv")}
        >
          {copy.common.exportCsv}
        </Button>
      </ScreenHeader>

      <form className="adm-filters" onSubmit={(e) => e.preventDefault()}>
        <div className="adm-filter">
          <label htmlFor="orders-status">{copy.orders.status}</label>
          <Select
            id="orders-status"
            value={search.status ?? ""}
            onChange={(e) => setSearch({ status: e.target.value || undefined })}
          >
            <option value="">{copy.orders.allStatuses}</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {copy.orders.statusLabel[status]}
              </option>
            ))}
          </Select>
        </div>
        <div className="adm-filter">
          <label htmlFor="orders-from">{copy.orders.from}</label>
          <Input
            id="orders-from"
            type="date"
            value={search.from ?? ""}
            onChange={(e) => setSearch({ from: e.target.value || undefined })}
          />
        </div>
        <div className="adm-filter">
          <label htmlFor="orders-to">{copy.orders.to}</label>
          <Input
            id="orders-to"
            type="date"
            value={search.to ?? ""}
            onChange={(e) => setSearch({ to: e.target.value || undefined })}
          />
        </div>
        <div className="adm-filter adm-filter--grow">
          <label htmlFor="orders-q">{copy.common.search}</label>
          <Input
            id="orders-q"
            type="search"
            placeholder={copy.orders.searchPlaceholder}
            defaultValue={search.q ?? ""}
            onChange={(e) => {
              const value = e.target.value
              if (value === "" || value.length >= 2) setSearch({ q: value || undefined })
            }}
          />
        </div>
      </form>

      {orders.isPending ? (
        <Skeleton height="20rem" />
      ) : orders.isError ? (
        <LoadError retry={() => orders.refetch()} />
      ) : (
        <>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">{copy.orders.number}</th>
                  <th scope="col">{copy.orders.status}</th>
                  <th scope="col">{copy.orders.customer}</th>
                  <th scope="col" className="adm-num">
                    {copy.orders.items}
                  </th>
                  <th scope="col" className="adm-num">
                    {copy.orders.total}
                  </th>
                  <th scope="col">{copy.orders.proof}</th>
                  <th scope="col">{copy.orders.created}</th>
                </tr>
              </thead>
              <tbody>
                {orders.data.items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="adm-empty-cell">
                      {copy.common.emptyTable}
                    </td>
                  </tr>
                ) : (
                  orders.data.items.map((order) => (
                    <tr
                      key={order.id}
                      className="adm-row-click"
                      tabIndex={0}
                      onClick={() => navigate({ search: (c) => ({ ...c, selected: order.id }) })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          navigate({ search: (c) => ({ ...c, selected: order.id }) })
                        }
                      }}
                    >
                      <td className="adm-mono">{order.orderNumber}</td>
                      <td>
                        <Badge tone={statusTone(order.status)}>
                          {copy.orders.statusLabel[order.status]}
                        </Badge>
                      </td>
                      <td>{order.email}</td>
                      <td className="adm-num">{order.itemCount}</td>
                      <td className="adm-num">{price(order.total)}</td>
                      <td>
                        {order.proofStatus ? (
                          <Badge
                            tone={
                              order.proofStatus === "pending"
                                ? "warn"
                                : order.proofStatus === "approved"
                                  ? "success"
                                  : "danger"
                            }
                          >
                            {copy.orders.proofStatus[order.proofStatus]}
                          </Badge>
                        ) : (
                          copy.common.none
                        )}
                      </td>
                      <td>{formatDateTime(order.createdAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={orders.data.page}
            pageSize={orders.data.pageSize}
            total={orders.data.total}
            onPage={(page) => navigate({ search: (c) => ({ ...c, page }) })}
          />
        </>
      )}

      {search.selected ? (
        <OrderDetailDrawer
          orderId={search.selected}
          onClose={() => navigate({ search: (c) => ({ ...c, selected: undefined }) })}
        />
      ) : null}
    </div>
  )
}

function OrderDetailDrawer({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const order = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => api.get<AdminOrderDetail>(`/v1/admin/orders/${orderId}`),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["order", orderId] })
    queryClient.invalidateQueries({ queryKey: ["orders"] })
    queryClient.invalidateQueries({ queryKey: ["stats"] })
  }

  return (
    <Drawer open onClose={onClose} title={copy.orders.detail} className="adm-order-drawer">
      {order.isPending ? (
        <Skeleton height="24rem" />
      ) : order.isError ? (
        <LoadError retry={() => order.refetch()} />
      ) : (
        <OrderDetailBody order={order.data} onChanged={invalidate} />
      )}
    </Drawer>
  )
}

function OrderDetailBody({ order, onChanged }: { order: AdminOrderDetail; onChanged: () => void }) {
  return (
    <div className="adm-order-detail">
      <header className="adm-order-head">
        <div>
          <p className="adm-order-number">{order.orderNumber}</p>
          <p className="adm-muted">{formatDateTime(order.createdAt)}</p>
        </div>
        <Badge tone={statusTone(order.status)}>{copy.orders.statusLabel[order.status]}</Badge>
      </header>

      <section className="adm-order-section">
        <h3>{copy.orders.items}</h3>
        <ul className="adm-order-items">
          {order.items.map((item) => (
            <li key={`${item.sku}-${item.size}`}>
              <span>
                {item.productName} · {item.size}
                {item.color ? ` · ${item.color}` : ""} ×{item.qty}
              </span>
              <span className="adm-num">{price(item.unitPrice)}</span>
            </li>
          ))}
        </ul>
        <dl className="adm-order-totals">
          <div>
            <dt>Subtotal</dt>
            <dd>{price(order.subtotal)}</dd>
          </div>
          <div>
            <dt>Shipping</dt>
            <dd>{price(order.shipping)}</dd>
          </div>
          <div className="adm-order-totals-total">
            <dt>Total</dt>
            <dd>{price(order.total)}</dd>
          </div>
        </dl>
      </section>

      <ProofSection order={order} onChanged={onChanged} />
      <TransitionSection order={order} onChanged={onChanged} />
      {order.status === "packing" ? <ShipSection order={order} onChanged={onChanged} /> : null}

      <section className="adm-order-section">
        <h3>{copy.orders.contact}</h3>
        <p className="adm-muted">
          {order.email} · {order.phone}
          {order.lineId ? ` · LINE ${order.lineId}` : ""}
        </p>
        {order.customerHeightCm || order.customerWeightKg ? (
          <p className="adm-muted">
            {copy.orders.fitInfo}: {order.customerHeightCm ?? "—"} cm /{" "}
            {order.customerWeightKg ?? "—"} kg
          </p>
        ) : null}
        {order.note ? (
          <p className="adm-order-note">
            {copy.orders.customerNote}: “{order.note}”
          </p>
        ) : null}
      </section>

      <section className="adm-order-section">
        <h3>{copy.orders.shippingAddress}</h3>
        <address className="adm-muted adm-address">
          {order.shippingAddress.recipient}
          <br />
          {order.shippingAddress.line1}
          {order.shippingAddress.line2 ? (
            <>
              <br />
              {order.shippingAddress.line2}
            </>
          ) : null}
          <br />
          {order.shippingAddress.subdistrict}, {order.shippingAddress.district}
          <br />
          {order.shippingAddress.province} {order.shippingAddress.postalCode} ·{" "}
          {order.shippingAddress.phone}
        </address>
      </section>

      <NoteSection order={order} onChanged={onChanged} />

      <section className="adm-order-section">
        <h3>{copy.orders.history}</h3>
        <ol className="adm-history">
          {order.history.map((event) => (
            <li key={`${event.at}-${event.label}`}>
              <span className="adm-history-time">{formatDateTime(event.at)}</span>
              <span>{event.label}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

function ProofSection({ order, onChanged }: { order: AdminOrderDetail; onChanged: () => void }) {
  const [zoomOpen, setZoomOpen] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [reason, setReason] = useState("")

  // Slips stream through the authenticated API (no presigned URL to leak);
  // gcTime 0 so a revoked object URL is never replayed from the query cache.
  const proofUrl = useQuery({
    queryKey: ["proof-blob", order.id, order.proof?.id],
    queryFn: () => fetchBlobUrl(`/v1/admin/orders/${order.id}/proof`),
    enabled: order.proof !== null,
    staleTime: 60_000,
    gcTime: 0,
  })
  const blobUrl = proofUrl.data
  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl)
    }
  }, [blobUrl])

  const approve = useMutation({
    mutationFn: () => api.post(`/v1/admin/orders/${order.id}/approve-proof`),
    onSuccess: () => {
      toast(copy.common.saved)
      onChanged()
    },
    onError: (error) => toast(error.message, "error"),
  })
  const reject = useMutation({
    mutationFn: () => api.post(`/v1/admin/orders/${order.id}/reject-proof`, { reason }),
    onSuccess: () => {
      toast(copy.common.saved)
      setRejectOpen(false)
      onChanged()
    },
    onError: (error) => toast(error.message, "error"),
  })

  if (!order.payment) return null
  return (
    <section className="adm-order-section" data-hook="proof">
      <h3>{copy.orders.slipViewer}</h3>
      <p className="adm-muted">
        {copy.orders.payment}: {order.payment.provider} · {price(order.payment.amount)} ·{" "}
        {order.payment.status}
      </p>
      {order.proof ? (
        <>
          <p className="adm-muted">
            {copy.orders.proofStatus[order.proof.status]}
            {order.proof.declaredAmount
              ? ` · ${copy.orders.declared} ${price(order.proof.declaredAmount)}`
              : ""}
            {order.proof.rejectReason ? ` · “${order.proof.rejectReason}”` : ""}
          </p>
          {blobUrl ? (
            <button
              type="button"
              className="adm-slip-thumb"
              onClick={() => setZoomOpen(true)}
              title={copy.orders.slipZoom}
            >
              <img src={blobUrl} alt={copy.orders.slipViewer} />
            </button>
          ) : (
            <Skeleton height="10rem" width="8rem" />
          )}
          {order.proof.status === "pending" ? (
            <div className="adm-btn-row">
              <Button size="sm" loading={approve.isPending} onClick={() => approve.mutate()}>
                {copy.orders.approve}
              </Button>
              <Button size="sm" variant="danger" onClick={() => setRejectOpen(true)}>
                {copy.orders.reject}
              </Button>
            </div>
          ) : null}
          <Dialog
            open={zoomOpen}
            onClose={() => setZoomOpen(false)}
            title={copy.orders.slipViewer}
            className="adm-slip-zoom"
          >
            {blobUrl ? <img src={blobUrl} alt={copy.orders.slipViewer} /> : null}
          </Dialog>
          <Dialog open={rejectOpen} onClose={() => setRejectOpen(false)} title={copy.orders.reject}>
            <div className="adm-form">
              <Field label={copy.orders.rejectReason} required>
                {(props) => (
                  <Textarea
                    {...props}
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                )}
              </Field>
              <Button
                variant="danger"
                disabled={reason.trim().length < 3}
                loading={reject.isPending}
                onClick={() => reject.mutate()}
              >
                {copy.orders.rejectConfirm}
              </Button>
            </div>
          </Dialog>
        </>
      ) : (
        <p className="adm-muted">{copy.orders.noProof}</p>
      )}
    </section>
  )
}

function TransitionSection({
  order,
  onChanged,
}: {
  order: AdminOrderDetail
  onChanged: () => void
}) {
  const transition = useMutation({
    mutationFn: (to: string) => api.post(`/v1/admin/orders/${order.id}/transition`, { to }),
    onSuccess: () => {
      toast(copy.common.saved)
      onChanged()
    },
    onError: (error) => toast(error.message, "error"),
  })

  // Approve/reject own their buttons; shipping has its own form.
  const targets = order.nextStatuses.filter(
    (status) => !["confirmed", "pending_payment", "shipped"].includes(status),
  )
  if (targets.length === 0) return null
  return (
    <section className="adm-order-section" data-hook="transitions">
      <h3>{copy.orders.transition}</h3>
      <div className="adm-btn-row">
        {targets.map((status) => (
          <Button
            key={status}
            size="sm"
            variant={["cancelled", "refunded", "expired"].includes(status) ? "danger" : "secondary"}
            loading={transition.isPending}
            onClick={() => transition.mutate(status)}
          >
            {copy.orders.statusLabel[status]}
          </Button>
        ))}
      </div>
    </section>
  )
}

function ShipSection({ order, onChanged }: { order: AdminOrderDetail; onChanged: () => void }) {
  const [carrier, setCarrier] = useState("Thailand Post EMS")
  const [trackingNumber, setTrackingNumber] = useState("")
  const [trackingUrl, setTrackingUrl] = useState("")

  const ship = useMutation({
    mutationFn: () =>
      api.post(`/v1/admin/orders/${order.id}/ship`, {
        carrier,
        trackingNumber,
        trackingUrl: trackingUrl || undefined,
      }),
    onSuccess: () => {
      toast(copy.common.saved)
      onChanged()
    },
    onError: (error) => toast(error.message, "error"),
  })

  return (
    <section className="adm-order-section" data-hook="ship">
      <h3>{copy.orders.ship}</h3>
      <div className="adm-form">
        <Field label={copy.orders.carrier} required>
          {(props) => (
            <Input {...props} value={carrier} onChange={(e) => setCarrier(e.target.value)} />
          )}
        </Field>
        <Field label={copy.orders.trackingNumber} required>
          {(props) => (
            <Input
              {...props}
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
            />
          )}
        </Field>
        <Field label={copy.orders.trackingUrl}>
          {(props) => (
            <Input
              {...props}
              type="url"
              value={trackingUrl}
              onChange={(e) => setTrackingUrl(e.target.value)}
            />
          )}
        </Field>
        <Button
          disabled={!carrier.trim() || !trackingNumber.trim()}
          loading={ship.isPending}
          onClick={() => ship.mutate()}
        >
          {copy.orders.shipConfirm}
        </Button>
      </div>
    </section>
  )
}

function NoteSection({ order, onChanged }: { order: AdminOrderDetail; onChanged: () => void }) {
  const [note, setNote] = useState(order.adminNote ?? "")
  const save = useMutation({
    mutationFn: () => api.patch(`/v1/admin/orders/${order.id}/note`, { adminNote: note }),
    onSuccess: () => {
      toast(copy.common.saved)
      onChanged()
    },
    onError: (error) => toast(error.message, "error"),
  })
  return (
    <section className="adm-order-section">
      <h3>{copy.orders.adminNote}</h3>
      <div className="adm-form">
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        <Button
          size="sm"
          variant="secondary"
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          {copy.orders.adminNoteSave}
        </Button>
      </div>
    </section>
  )
}
