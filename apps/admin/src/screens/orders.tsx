import type { AdminOrderDetail, AdminOrderRow } from "@arthen/contracts"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate, useSearch } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { Download, ExternalLink, Plus, Search, Truck, X } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import {
  Badge,
  type BadgeTone,
  Button,
  DataTable,
  DatePicker,
  Dialog,
  DialogContent,
  Field,
  Form,
  Input,
  PageHeader,
  Pagination,
  QueryView,
  Select,
  type SelectOption,
  SheetContent,
  Skeleton,
  TableSkeleton,
  Textarea,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { api, downloadCsv, fetchBlobUrl } from "@/lib/api"
import { formatDateTime, price } from "@/lib/format"
import type { OrdersSearch } from "@/router"
import {
  BulkBar,
  NewOrderDialog,
  NotificationsSection,
  RefundSection,
  SavedViews,
} from "./orders-ops"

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
] as const

const STATUS_TONE: Record<string, BadgeTone> = {
  payment_submitted: "warn",
  confirmed: "info",
  in_production: "info",
  packing: "info",
  shipped: "success",
  delivered: "success",
  expired: "danger",
  cancelled: "danger",
  refunded: "danger",
}

const PROOF_TONE: Record<string, BadgeTone> = {
  pending: "warn",
  approved: "success",
  rejected: "danger",
}

const STATUS_OPTIONS: SelectOption[] = [
  { value: "all", label: copy.orders.allStatuses },
  ...STATUSES.map((status) => ({ value: status, label: copy.orders.statusLabel[status] })),
]

export function OrderStatusBadge({ status }: { status: string }) {
  return (
    <Badge tone={STATUS_TONE[status] ?? "neutral"} dot>
      {copy.orders.statusLabel[status] ?? status}
    </Badge>
  )
}

export function ProofBadge({ status }: { status: string | null }) {
  if (!status) return <span className="muted">{copy.common.none}</span>
  return <Badge tone={PROOF_TONE[status] ?? "neutral"}>{copy.orders.proofStatus[status]}</Badge>
}

const COLUMNS: ColumnDef<AdminOrderRow, unknown>[] = [
  {
    id: "orderNumber",
    header: copy.orders.number,
    cell: ({ row }) => <span className="mono">{row.original.orderNumber}</span>,
    meta: { className: "shrink" },
  },
  {
    id: "status",
    header: copy.orders.status,
    cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
  },
  { id: "email", header: copy.orders.customer, accessorKey: "email" },
  { id: "itemCount", header: copy.orders.items, accessorKey: "itemCount", meta: { numeric: true } },
  {
    id: "total",
    header: copy.orders.total,
    cell: ({ row }) => price(row.original.total),
    meta: { numeric: true },
  },
  {
    id: "proof",
    header: copy.orders.proof,
    cell: ({ row }) => <ProofBadge status={row.original.proofStatus} />,
  },
  {
    id: "createdAt",
    header: copy.orders.created,
    cell: ({ row }) => <span className="muted">{formatDateTime(row.original.createdAt)}</span>,
    meta: { className: "shrink" },
  },
]

interface OrderList {
  items: AdminOrderRow[]
  total: number
  page: number
  pageSize: number
}

export function OrdersScreen() {
  const search = useSearch({ from: "/orders" })
  const navigate = useNavigate({ from: "/orders" })
  const setSearch = useCallback(
    (patch: Partial<OrdersSearch>) =>
      navigate({ search: (current) => ({ ...current, page: 1, ...patch }) }),
    [navigate],
  )

  // Typing is local; the URL (and the query behind it) follows after a pause.
  const [q, setQ] = useState(search.q ?? "")
  const term = useDebouncedValue(q.trim())
  useEffect(() => {
    const next = term.length >= 2 ? term : undefined
    if (next !== search.q) setSearch({ q: next })
  }, [term, search.q, setSearch])

  const params = new URLSearchParams()
  for (const key of ["status", "q", "from", "to"] as const) {
    const value = search[key]
    if (value) params.set(key, value)
  }
  params.set("page", String(search.page))

  const orders = useQuery({
    queryKey: ["orders", params.toString()],
    queryFn: () => api.get<OrderList>(`/v1/admin/orders?${params}`),
  })
  const hasFilters = Boolean(search.status || search.q || search.from || search.to)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [creating, setCreating] = useState(false)
  const queryClient = useQueryClient()

  return (
    <div className="screen" data-hook="orders">
      <PageHeader
        title={copy.orders.title}
        description={copy.orders.subtitle}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => downloadCsv("/v1/admin/export/orders.csv", "orders.csv")}
            >
              <Download />
              {copy.common.exportCsv}
            </Button>
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {copy.orders.newOrder}
            </Button>
          </>
        }
      />

      <SavedViews
        current={{ status: search.status, q: search.q, from: search.from, to: search.to }}
        onApply={(view) => {
          setQ(view.q ?? "")
          navigate({ search: { page: 1, ...view } })
        }}
      />

      <div className="filters">
        <Field label={copy.orders.status}>
          <Select
            value={search.status ?? "all"}
            onValueChange={(value) => setSearch({ status: value === "all" ? undefined : value })}
            options={STATUS_OPTIONS}
          />
        </Field>
        <Field label={copy.orders.from}>
          <DatePicker
            value={search.from ?? ""}
            onChange={(value) => setSearch({ from: value || undefined })}
          />
        </Field>
        <Field label={copy.orders.to}>
          <DatePicker
            value={search.to ?? ""}
            onChange={(value) => setSearch({ to: value || undefined })}
          />
        </Field>
        <Field label={copy.common.search} className="filters__grow">
          <Input
            type="search"
            leadingIcon={<Search />}
            placeholder={copy.orders.searchPlaceholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </Field>
        {hasFilters ? (
          <Button
            variant="ghost"
            onClick={() => {
              setQ("")
              navigate({ search: { page: 1 } })
            }}
          >
            <X />
            {copy.common.clearFilters}
          </Button>
        ) : null}
      </div>

      <QueryView query={orders} skeleton={<TableSkeleton rows={8} columns={7} />}>
        {(data) => (
          <>
            <BulkBar
              selected={selected}
              rows={data.items}
              onClear={() => setSelected(new Set())}
              onChanged={() => {
                queryClient.invalidateQueries({ queryKey: ["orders"] })
                queryClient.invalidateQueries({ queryKey: ["stats"] })
              }}
            />
            <DataTable
              columns={COLUMNS}
              data={data.items}
              getRowId={(order) => order.id}
              selected={selected}
              onSelectedChange={setSelected}
              selectLabel={copy.orders.number}
              onRowClick={(order) => navigate({ search: (c) => ({ ...c, selected: order.id }) })}
              emptyMessage={hasFilters ? copy.orders.noMatches : copy.common.emptyTable}
            />
            <Pagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onPage={(page) => navigate({ search: (c) => ({ ...c, page }) })}
            />
          </>
        )}
      </QueryView>

      {creating ? (
        <NewOrderDialog
          onClose={() => setCreating(false)}
          onCreated={() => {
            queryClient.invalidateQueries({ queryKey: ["orders"] })
            queryClient.invalidateQueries({ queryKey: ["stats"] })
          }}
        />
      ) : null}

      <OrderSheet
        orderId={search.selected ?? null}
        onClose={() => navigate({ search: (c) => ({ ...c, selected: undefined }) })}
      />
    </div>
  )
}

// ── Detail sheet ────────────────────────────────────────────────────

function OrderSheet({ orderId, onClose }: { orderId: string | null; onClose: () => void }) {
  // Keep the last id mounted while the sheet animates out.
  const [shownId, setShownId] = useState(orderId)
  useEffect(() => {
    if (orderId) setShownId(orderId)
  }, [orderId])

  return (
    <Dialog
      open={orderId !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      {shownId ? <OrderSheetContent orderId={shownId} /> : null}
    </Dialog>
  )
}

function OrderSheetContent({ orderId }: { orderId: string }) {
  const queryClient = useQueryClient()
  const order = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => api.get<AdminOrderDetail>(`/v1/admin/orders/${orderId}`),
  })
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["order", orderId] })
    queryClient.invalidateQueries({ queryKey: ["orders"] })
    queryClient.invalidateQueries({ queryKey: ["payments"] })
    queryClient.invalidateQueries({ queryKey: ["stats"] })
  }
  const data = order.data
  const proofPending = data?.proof?.status === "pending"
  // Money confirmed without a reviewed slip: unpaid orders, and expired ones
  // whose transfer came late.
  const manualMode =
    data?.status === "pending_payment" ? "mark-paid" : data?.status === "expired" ? "late" : null

  return (
    <SheetContent
      size="lg"
      title={data ? <span className="mono">{data.orderNumber}</span> : copy.orders.detail}
      description={
        data ? (
          <span className="inline">
            <OrderStatusBadge status={data.status} />
            {formatDateTime(data.createdAt)}
          </span>
        ) : undefined
      }
      footer={
        data && proofPending ? (
          <ProofActions order={data} onChanged={invalidate} />
        ) : data && manualMode ? (
          <ManualPaymentAction order={data} mode={manualMode} onChanged={invalidate} />
        ) : undefined
      }
    >
      <QueryView query={order} skeleton={<OrderSkeleton />}>
        {(detail) => <OrderDetail order={detail} onChanged={invalidate} />}
      </QueryView>
    </SheetContent>
  )
}

function OrderSkeleton() {
  return (
    <div className="order" aria-busy="true">
      <Skeleton height="6rem" />
      <Skeleton height="10rem" />
      <Skeleton height="8rem" />
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="order__section">
      <h3 className="order__section-title">{title}</h3>
      {children}
    </section>
  )
}

function OrderDetail({ order, onChanged }: { order: AdminOrderDetail; onChanged: () => void }) {
  const address = order.shippingAddress
  return (
    <div className="order">
      <Section title={copy.orders.items}>
        <ul className="order__items">
          {order.items.map((item) => (
            <li key={`${item.sku}-${item.size}`}>
              <span>
                {item.productName} · {item.size}
                {item.color ? ` · ${item.color}` : ""} × {item.qty}
              </span>
              <span className="num">{price(item.unitPrice)}</span>
            </li>
          ))}
        </ul>
        <dl className="order__totals">
          <div>
            <dt>{copy.orders.subtotal}</dt>
            <dd className="num">{price(order.subtotal)}</dd>
          </div>
          <div>
            <dt>{copy.orders.shipping}</dt>
            <dd className="num">{price(order.shipping)}</dd>
          </div>
          {order.discount.amountMinor > 0 ? (
            <div>
              <dt>{copy.orders.discount}</dt>
              <dd className="num">−{price(order.discount)}</dd>
            </div>
          ) : null}
          <div className="order__totals-total">
            <dt>{copy.orders.total}</dt>
            <dd className="num">{price(order.total)}</dd>
          </div>
        </dl>
      </Section>

      <ProofSection order={order} />
      <TransitionSection order={order} onChanged={onChanged} />
      {order.status === "packing" ? <ShipSection order={order} onChanged={onChanged} /> : null}
      {order.shipment ? (
        <Section title={copy.orders.shipment}>
          <dl className="kv">
            <dt>{copy.orders.carrier}</dt>
            <dd>{order.shipment.carrier}</dd>
            <dt>{copy.orders.trackingNumber}</dt>
            <dd className="inline">
              <span className="mono">{order.shipment.trackingNumber}</span>
              {order.shipment.trackingUrl ? (
                <a
                  className="link"
                  href={order.shipment.trackingUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink />
                </a>
              ) : null}
            </dd>
          </dl>
        </Section>
      ) : null}

      <Section title={copy.orders.contact}>
        <dl className="kv">
          <dt>{copy.settings.email}</dt>
          <dd>{order.email}</dd>
          <dt>{copy.orders.phone}</dt>
          <dd className="mono">{order.phone}</dd>
          {order.lineId ? (
            <>
              <dt>{copy.orders.line}</dt>
              <dd>{order.lineId}</dd>
            </>
          ) : null}
          {order.customerHeightCm || order.customerWeightKg ? (
            <>
              <dt>{copy.orders.fitInfo}</dt>
              <dd className="num">
                {order.customerHeightCm ?? "—"} cm / {order.customerWeightKg ?? "—"} kg
              </dd>
            </>
          ) : null}
        </dl>
        {order.note ? (
          <p className="order__note">
            <strong>{copy.orders.customerNote}:</strong> “{order.note}”
          </p>
        ) : null}
      </Section>

      <Section title={copy.orders.shippingAddress}>
        <address className="order__address">
          {address.recipient}
          <br />
          {address.line1}
          {address.line2 ? (
            <>
              <br />
              {address.line2}
            </>
          ) : null}
          <br />
          {address.subdistrict}, {address.district}
          <br />
          {address.province} {address.postalCode} · {address.phone}
        </address>
      </Section>

      <RefundSection order={order} onChanged={onChanged} />
      <NoteSection order={order} onChanged={onChanged} />
      <NotificationsSection order={order} onChanged={onChanged} />

      <Section title={copy.orders.history}>
        <ol className="timeline">
          {order.history.map((event) => (
            <li className="timeline__item" key={`${event.at}-${event.label}`}>
              <span className="timeline__time">{formatDateTime(event.at)}</span>
              <span className="timeline__label">{event.label}</span>
            </li>
          ))}
        </ol>
      </Section>
    </div>
  )
}

/** Slip viewer: the image streams through the authenticated API. */
function ProofSection({ order }: { order: AdminOrderDetail }) {
  const [zoomOpen, setZoomOpen] = useState(false)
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

  if (!order.payment) return null
  return (
    <Section title={copy.orders.slipViewer}>
      <dl className="kv" data-hook="proof">
        <dt>{copy.orders.payment}</dt>
        <dd>
          {order.payment.provider} · {price(order.payment.amount)} · {order.payment.status}
        </dd>
        {order.payment.manualReference ? (
          <>
            <dt>{copy.orders.manualReference}</dt>
            <dd>{order.payment.manualReference}</dd>
          </>
        ) : null}
        {order.proofRejections > 0 ? (
          <>
            <dt>{copy.orders.reject}</dt>
            <dd>{copy.orders.rejectionsSoFar(order.proofRejections)}</dd>
          </>
        ) : null}
        {order.proof ? (
          <>
            <dt>{copy.orders.proof}</dt>
            <dd className="inline">
              <ProofBadge status={order.proof.status} />
              {order.proof.declaredAmount
                ? `${copy.orders.declared} ${price(order.proof.declaredAmount)}`
                : null}
            </dd>
            {order.proof.rejectReason ? (
              <>
                <dt>{copy.orders.rejectReason}</dt>
                <dd>“{order.proof.rejectReason}”</dd>
              </>
            ) : null}
          </>
        ) : null}
      </dl>
      {order.proof ? (
        blobUrl ? (
          <button
            type="button"
            className="slip"
            onClick={() => setZoomOpen(true)}
            title={copy.orders.slipZoom}
          >
            <img src={blobUrl} alt={copy.orders.slipViewer} />
          </button>
        ) : (
          <Skeleton height="10rem" width="8rem" />
        )
      ) : (
        <p className="muted">{copy.orders.noProof}</p>
      )}
      <Dialog open={zoomOpen} onOpenChange={setZoomOpen}>
        <DialogContent size="lg" title={copy.orders.slipViewer} className="slip-zoom">
          {blobUrl ? <img src={blobUrl} alt={copy.orders.slipViewer} /> : null}
        </DialogContent>
      </Dialog>
    </Section>
  )
}

/** Approve / reject, pinned to the sheet footer while a slip needs review. */
function ProofActions({ order, onChanged }: { order: AdminOrderDetail; onChanged: () => void }) {
  const [rejectOpen, setRejectOpen] = useState(false)
  const [reason, setReason] = useState("")
  // Mirrors PROOF_REJECTION_LIMIT (2): one earlier rejection means this one cancels.
  const lastChance = order.proofRejections >= 1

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

  return (
    <>
      <Button variant="outline" onClick={() => setRejectOpen(true)}>
        {copy.orders.reject}
      </Button>
      <Button loading={approve.isPending} onClick={() => approve.mutate()}>
        {copy.orders.approve}
      </Button>
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent
          title={copy.orders.reject}
          footer={
            <>
              <Button variant="ghost" onClick={() => setRejectOpen(false)}>
                {copy.common.cancel}
              </Button>
              <Button
                variant="danger"
                disabled={reason.trim().length < 3}
                loading={reject.isPending}
                onClick={() => reject.mutate()}
              >
                {lastChance ? copy.orders.rejectCancelConfirm : copy.orders.rejectConfirm}
              </Button>
            </>
          }
        >
          <div className="stack">
            <p className={lastChance ? "form__error" : "muted"} data-hook="reject-note">
              {lastChance ? copy.orders.rejectLastChance : copy.orders.rejectRetryNote}
            </p>
            <Field label={copy.orders.rejectReason} required>
              <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

/**
 * Confirm money that came in without a reviewed slip, recording what the bank
 * showed. "mark-paid" is for an order still awaiting payment; "late" is for one
 * that expired before the transfer landed, and takes its stock back if it can.
 */
function ManualPaymentAction({
  order,
  mode,
  onChanged,
}: {
  order: AdminOrderDetail
  mode: "mark-paid" | "late"
  onChanged: () => void
}) {
  const [open, setOpen] = useState(false)
  const [reference, setReference] = useState("")
  const label = mode === "late" ? copy.orders.confirmLate : copy.orders.confirmPayment
  const hint = mode === "late" ? copy.orders.confirmLateHint : copy.orders.confirmPaymentHint

  const confirm = useMutation({
    mutationFn: () =>
      api.post(`/v1/admin/orders/${order.id}/${mode === "late" ? "confirm-late" : "mark-paid"}`, {
        reference: reference.trim(),
      }),
    onSuccess: () => {
      toast(copy.common.saved)
      setOpen(false)
      setReference("")
      onChanged()
    },
    onError: (error) => toast(error.message, "error"),
  })

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} data-hook="manual-payment">
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={label}
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                {copy.common.cancel}
              </Button>
              <Button
                disabled={reference.trim().length < 3}
                loading={confirm.isPending}
                onClick={() => confirm.mutate()}
              >
                {copy.orders.confirmPaymentConfirm}
              </Button>
            </>
          }
        >
          <div className="stack">
            <p className="muted">{hint}</p>
            <dl className="kv">
              <dt>{copy.orders.total}</dt>
              <dd className="num">{price(order.total)}</dd>
              <dt>{copy.orders.recipient}</dt>
              <dd>{order.shippingAddress.recipient}</dd>
            </dl>
            <Field label={copy.orders.bankReference} hint={copy.orders.bankReferenceHint} required>
              <Input value={reference} onChange={(e) => setReference(e.target.value)} />
            </Field>
          </div>
        </DialogContent>
      </Dialog>
    </>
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
    <Section title={copy.orders.transition}>
      <p className="muted">{copy.orders.transitionHint}</p>
      <div className="btn-row" data-hook="transitions">
        {targets.map((status) => (
          <Button
            key={status}
            size="sm"
            variant={["cancelled", "refunded", "expired"].includes(status) ? "danger" : "secondary"}
            loading={transition.isPending && transition.variables === status}
            disabled={transition.isPending}
            onClick={() => transition.mutate(status)}
          >
            {copy.orders.statusLabel[status]}
          </Button>
        ))}
      </div>
    </Section>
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
    <Section title={copy.orders.ship}>
      <p className="muted">{copy.orders.shipHint}</p>
      <Form data-hook="ship" onSubmit={() => ship.mutate()}>
        <Field label={copy.orders.carrier} required>
          <Input value={carrier} onChange={(e) => setCarrier(e.target.value)} />
        </Field>
        <Field label={copy.orders.trackingNumber} required>
          <Input mono value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} />
        </Field>
        <Field label={`${copy.orders.trackingUrl} (${copy.common.optional})`}>
          <Input type="url" value={trackingUrl} onChange={(e) => setTrackingUrl(e.target.value)} />
        </Field>
        <div>
          <Button
            type="submit"
            disabled={!carrier.trim() || !trackingNumber.trim()}
            loading={ship.isPending}
          >
            <Truck />
            {copy.orders.shipConfirm}
          </Button>
        </div>
      </Form>
    </Section>
  )
}

function NoteSection({ order, onChanged }: { order: AdminOrderDetail; onChanged: () => void }) {
  const [note, setNote] = useState(order.adminNote ?? "")
  const dirty = note !== (order.adminNote ?? "")
  const save = useMutation({
    mutationFn: () => api.patch(`/v1/admin/orders/${order.id}/note`, { adminNote: note }),
    onSuccess: () => {
      toast(copy.common.saved)
      onChanged()
    },
    onError: (error) => toast(error.message, "error"),
  })
  return (
    <Section title={copy.orders.adminNote}>
      <Textarea
        rows={2}
        aria-label={copy.orders.adminNote}
        placeholder={copy.orders.adminNoteHint}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div>
        <Button
          size="sm"
          variant="secondary"
          disabled={!dirty}
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          {copy.orders.adminNoteSave}
        </Button>
      </div>
    </Section>
  )
}
