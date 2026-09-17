import type { AdminOrderDetail, AdminOrderRow } from "@arthen/contracts"
import { useMutation, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Bookmark, Copy, Plus, Printer, RotateCcw, Trash, X } from "lucide-react"
import { useCallback, useState } from "react"
import {
  Badge,
  type BadgeTone,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  Field,
  Form,
  FormRow,
  Input,
  Select,
  type SelectOption,
  Textarea,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { formatDateTime, minorToBaht, parseBahtToMinor, price } from "@/lib/format"
import { productsQuery } from "@/queries"
import type { OrdersSearch } from "@/router"

/*
 * The operational pieces of the Orders screen: refunds, the message log, a
 * manual order, bulk actions and saved views. Kept apart from orders.tsx so
 * that file stays the table and the sheet.
 */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="order__section">
      <h3 className="order__section-title">{title}</h3>
      {children}
    </section>
  )
}

// ── Refunds ─────────────────────────────────────────────────────────

const REFUNDABLE = ["confirmed", "in_production", "packing", "shipped", "delivered", "refunded"]

export function RefundSection({
  order,
  onChanged,
}: {
  order: AdminOrderDetail
  onChanged: () => void
}) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState("")
  const [reason, setReason] = useState("")
  const [transferRef, setTransferRef] = useState("")
  const [closeOrder, setCloseOrder] = useState(false)

  const left = order.total.amountMinor - order.refundedTotal.amountMinor
  const canRefund = REFUNDABLE.includes(order.status) && left > 0

  const record = useMutation({
    mutationFn: () =>
      api.post(`/v1/admin/orders/${order.id}/refunds`, {
        amountMinor: parseBahtToMinor(amount),
        reason,
        transferRef: transferRef || undefined,
        closeOrder,
      }),
    onSuccess: () => {
      toast(copy.common.saved)
      setOpen(false)
      setAmount("")
      setReason("")
      setTransferRef("")
      onChanged()
    },
    onError: (error: Error) => toast(error.message, "error"),
  })

  if (order.refunds.length === 0 && !canRefund) return null
  return (
    <Section title={copy.orders.refunds}>
      {order.refunds.length > 0 ? (
        <ul className="order__items">
          {order.refunds.map((r) => (
            <li key={r.id}>
              <span>
                {r.reason}
                {r.transferRef ? <span className="muted mono"> · {r.transferRef}</span> : null}
                {r.closesOrder ? (
                  <span className="muted"> · {copy.orders.refundClosed}</span>
                ) : null}
              </span>
              <span className="num">−{price(r.amount)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="split">
        <span className="muted">
          {copy.orders.refundedSoFar}: <span className="num">{price(order.refundedTotal)}</span>
        </span>
        {canRefund ? (
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
            <RotateCcw />
            {copy.orders.refund}
          </Button>
        ) : null}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={copy.orders.refund}
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                {copy.common.cancel}
              </Button>
              <Button
                variant="danger"
                loading={record.isPending}
                disabled={!amount || reason.trim().length < 3}
                onClick={() => record.mutate()}
              >
                {copy.orders.refundConfirm}
              </Button>
            </>
          }
        >
          <p className="muted">{copy.orders.refundHint}</p>
          <Form>
            <Field
              label={copy.orders.refundAmount}
              hint={copy.orders.refundAmountHint(
                price({ amountMinor: left, currency: order.total.currency }),
              )}
              required
            >
              <Input
                type="number"
                min={1}
                max={minorToBaht(left)}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label={copy.orders.refundReason} required>
              <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <Field label={copy.orders.refundRef}>
              <Input mono value={transferRef} onChange={(e) => setTransferRef(e.target.value)} />
            </Field>
            {order.status !== "refunded" ? (
              <Checkbox
                label={copy.orders.refundClose}
                checked={closeOrder}
                onCheckedChange={setCloseOrder}
              />
            ) : null}
          </Form>
        </DialogContent>
      </Dialog>
    </Section>
  )
}

// ── Notification log ────────────────────────────────────────────────

const NOTIFY_TONE: Record<string, BadgeTone> = {
  sent: "success",
  failed: "danger",
  skipped: "neutral",
}

export function NotificationsSection({
  order,
  onChanged,
}: {
  order: AdminOrderDetail
  onChanged: () => void
}) {
  const resend = useMutation({
    mutationFn: (id: string) => api.post(`/v1/admin/notifications/${id}/resend`),
    onSuccess: () => {
      toast(copy.orders.resent)
      onChanged()
    },
    onError: (error: Error) => toast(error.message, "error"),
  })
  return (
    <Section title={copy.orders.notifications}>
      <p className="muted">{copy.orders.notificationsHint}</p>
      {order.notifications.length === 0 ? (
        <p className="muted">{copy.orders.noNotifications}</p>
      ) : (
        <ol className="timeline">
          {order.notifications.map((n) => (
            <li className="timeline__item" key={n.id}>
              <span className="timeline__time">{formatDateTime(n.createdAt)}</span>
              <span className="timeline__label inline">
                <Badge tone={NOTIFY_TONE[n.status] ?? "neutral"}>
                  {copy.orders.notifyStatus[n.status] ?? n.status}
                </Badge>
                <span>
                  {copy.orders.notifyChannel[n.channel] ?? n.channel} · {n.subject ?? n.template}
                </span>
                {n.error ? <span className="muted">— {n.error}</span> : null}
                <Button
                  size="sm"
                  variant="ghost"
                  loading={resend.isPending && resend.variables === n.id}
                  onClick={() => resend.mutate(n.id)}
                >
                  {copy.orders.resend}
                </Button>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  )
}

// ── Manual order ────────────────────────────────────────────────────

interface Line {
  variantId: string
  qty: string
}

export function NewOrderDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: () => void
}) {
  const products = useQuery(productsQuery)
  const [lines, setLines] = useState<Line[]>([{ variantId: "", qty: "1" }])
  const [customer, setCustomer] = useState({ email: "", phone: "", lineId: "", note: "" })
  const [address, setAddress] = useState({
    recipient: "",
    line1: "",
    line2: "",
    subdistrict: "",
    district: "",
    province: "",
    postalCode: "",
  })
  const [markPaid, setMarkPaid] = useState(false)
  const [adminNote, setAdminNote] = useState("")
  const [result, setResult] = useState<{ orderNumber: string; payUrl: string } | null>(null)

  const variantOptions: SelectOption[] = (products.data?.items ?? [])
    .filter((row) => row.product.status === "active")
    .flatMap((row) =>
      row.variants.map((v) => ({
        value: v.id,
        label: `${row.product.name} · ${v.size}`,
      })),
    )

  const create = useMutation({
    mutationFn: () =>
      api.post<{ orderNumber: string; payUrl: string }>("/v1/admin/orders", {
        items: lines
          .filter((l) => l.variantId)
          .map((l) => ({ variantId: l.variantId, qty: Number(l.qty) || 1 })),
        email: customer.email,
        phone: customer.phone,
        lineId: customer.lineId || undefined,
        note: customer.note || undefined,
        shippingAddress: { ...address, phone: customer.phone, line2: address.line2 || undefined },
        markPaid,
        adminNote: adminNote || undefined,
      }),
    onSuccess: (data) => {
      toast(copy.orders.orderCreated(data.orderNumber))
      setResult(data)
      onCreated()
    },
    onError: (error: Error) => toast(error.message, "error"),
  })

  const setLine = (i: number, patch: Partial<Line>) =>
    setLines((current) => current.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const ready =
    lines.some((l) => l.variantId) &&
    customer.email &&
    customer.phone &&
    address.recipient &&
    address.line1 &&
    address.subdistrict &&
    address.district &&
    address.province &&
    address.postalCode

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size="lg"
        title={copy.orders.newOrder}
        aria-describedby={undefined}
        footer={
          result ? (
            <Button onClick={onClose}>{copy.common.close}</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={onClose}>
                {copy.common.cancel}
              </Button>
              <Button loading={create.isPending} disabled={!ready} onClick={() => create.mutate()}>
                {copy.common.create}
              </Button>
            </>
          )
        }
      >
        {result ? (
          <Form>
            <p>{copy.orders.orderCreated(result.orderNumber)}</p>
            <Field label={copy.orders.payLink} hint={copy.orders.payLinkHint}>
              <div className="inline">
                <Input mono readOnly value={result.payUrl} />
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={copy.orders.copyPayLink}
                  onClick={() => {
                    navigator.clipboard.writeText(result.payUrl).then(
                      () => toast(copy.common.copied),
                      () => toast(copy.common.loadError, "error"),
                    )
                  }}
                >
                  <Copy />
                </Button>
              </div>
            </Field>
          </Form>
        ) : (
          <Form>
            <p className="muted">{copy.orders.newOrderHint}</p>
            <h3 className="order__section-title">{copy.orders.itemsSection}</h3>
            {lines.map((line, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional
              <FormRow key={i}>
                <Field label={copy.orders.variant}>
                  <Select
                    options={variantOptions}
                    value={line.variantId}
                    onValueChange={(value) => setLine(i, { variantId: value })}
                    placeholder={copy.orders.variant}
                  />
                </Field>
                <Field label={copy.orders.qty}>
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    value={line.qty}
                    onChange={(e) => setLine(i, { qty: e.target.value })}
                  />
                </Field>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={copy.common.remove}
                  disabled={lines.length === 1}
                  onClick={() => setLines((c) => c.filter((_, j) => j !== i))}
                >
                  <X />
                </Button>
              </FormRow>
            ))}
            <div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setLines((c) => [...c, { variantId: "", qty: "1" }])}
              >
                <Plus />
                {copy.orders.addItem}
              </Button>
            </div>

            <h3 className="order__section-title">{copy.orders.customerSection}</h3>
            <FormRow>
              <Field label={copy.settings.email} required>
                <Input
                  type="email"
                  value={customer.email}
                  onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                />
              </Field>
              <Field label={copy.orders.phone} required>
                <Input
                  value={customer.phone}
                  onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                />
              </Field>
              <Field label={copy.orders.line}>
                <Input
                  value={customer.lineId}
                  onChange={(e) => setCustomer({ ...customer, lineId: e.target.value })}
                />
              </Field>
            </FormRow>

            <h3 className="order__section-title">{copy.orders.addressSection}</h3>
            <Field label={copy.orders.recipient} required>
              <Input
                value={address.recipient}
                onChange={(e) => setAddress({ ...address, recipient: e.target.value })}
              />
            </Field>
            <Field label={copy.orders.line1} required>
              <Input
                value={address.line1}
                onChange={(e) => setAddress({ ...address, line1: e.target.value })}
              />
            </Field>
            <Field label={copy.orders.line2}>
              <Input
                value={address.line2}
                onChange={(e) => setAddress({ ...address, line2: e.target.value })}
              />
            </Field>
            <FormRow>
              <Field label={copy.orders.subdistrict} required>
                <Input
                  value={address.subdistrict}
                  onChange={(e) => setAddress({ ...address, subdistrict: e.target.value })}
                />
              </Field>
              <Field label={copy.orders.district} required>
                <Input
                  value={address.district}
                  onChange={(e) => setAddress({ ...address, district: e.target.value })}
                />
              </Field>
            </FormRow>
            <FormRow>
              <Field label={copy.orders.province} required>
                <Input
                  value={address.province}
                  onChange={(e) => setAddress({ ...address, province: e.target.value })}
                />
              </Field>
              <Field label={copy.orders.postalCode} required>
                <Input
                  value={address.postalCode}
                  onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                />
              </Field>
            </FormRow>

            <Field label={copy.orders.adminNote} hint={copy.orders.adminNoteHint}>
              <Textarea rows={2} value={adminNote} onChange={(e) => setAdminNote(e.target.value)} />
            </Field>
            <Checkbox
              label={copy.orders.markPaid}
              description={copy.orders.markPaidHint}
              checked={markPaid}
              onCheckedChange={setMarkPaid}
            />
          </Form>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ── Bulk bar ────────────────────────────────────────────────────────

const BULK_TARGETS = ["in_production", "packing", "delivered", "cancelled"] as const

export function BulkBar({
  selected,
  rows,
  onClear,
  onChanged,
}: {
  selected: ReadonlySet<string>
  rows: AdminOrderRow[]
  onClear: () => void
  onChanged: () => void
}) {
  const [to, setTo] = useState<string>("packing")
  const ids = [...selected]

  const move = useMutation({
    mutationFn: () =>
      api.post<{ done: number; failed: { id: string; error: string }[] }>(
        "/v1/admin/orders/bulk/transition",
        { ids, to },
      ),
    onSuccess: (data) => {
      toast(
        copy.orders.bulkDone(data.done, data.failed.length),
        data.failed.length ? "error" : "success",
      )
      onChanged()
      onClear()
    },
    onError: (error: Error) => toast(error.message, "error"),
  })

  const exportSelected = () => {
    const chosen = rows.filter((r) => selected.has(r.id))
    const cell = (v: string | number) => {
      const s = String(v)
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const lines = [
      ["order", "status", "email", "total", "items", "placed"],
      ...chosen.map((r) => [
        r.orderNumber,
        r.status,
        r.email,
        (r.total.amountMinor / 100).toFixed(2),
        r.itemCount,
        r.createdAt,
      ]),
    ]
    const blob = new Blob([`﻿${lines.map((l) => l.map(cell).join(",")).join("\r\n")}`], {
      type: "text/csv;charset=utf-8",
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = "orders-selected.csv"
    a.click()
    URL.revokeObjectURL(url)
  }

  if (selected.size === 0) return null
  return (
    <section className="bulk-bar" aria-label={copy.orders.selected(selected.size)}>
      <span className="bulk-bar__count">{copy.orders.selected(selected.size)}</span>
      <Button variant="ghost" size="sm" onClick={onClear}>
        <X />
        {copy.orders.clearSelection}
      </Button>
      <span className="bulk-bar__spacer" />
      <Select
        size="sm"
        value={to}
        onValueChange={setTo}
        options={BULK_TARGETS.map((s) => ({ value: s, label: copy.orders.statusLabel[s] }))}
      />
      <Button size="sm" variant="secondary" loading={move.isPending} onClick={() => move.mutate()}>
        {copy.orders.bulkMove}
      </Button>
      <Button size="sm" variant="outline" asChild>
        <Link to="/orders/print" search={{ ids: ids.join(",") }} target="_blank">
          <Printer />
          {copy.orders.bulkPrint}
        </Link>
      </Button>
      <Button size="sm" variant="outline" onClick={exportSelected}>
        {copy.orders.bulkExport}
      </Button>
    </section>
  )
}

// ── Saved views ─────────────────────────────────────────────────────

interface SavedView {
  name: string
  search: Pick<OrdersSearch, "status" | "q" | "from" | "to">
}

const VIEWS_KEY = "arthen-admin-order-views"

function readViews(): SavedView[] {
  try {
    const raw = localStorage.getItem(VIEWS_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? (parsed as SavedView[]).filter((v) => v?.name) : []
  } catch {
    return []
  }
}

/**
 * Filter presets, kept in this browser. Nothing here is worth a round trip:
 * the whole point is that "slips to review" is one click, and localStorage
 * is faster than any request.
 */
export function SavedViews({
  current,
  onApply,
}: {
  current: SavedView["search"]
  onApply: (search: SavedView["search"]) => void
}) {
  const [views, setViews] = useState<SavedView[]>(readViews)
  const persist = useCallback((next: SavedView[]) => {
    setViews(next)
    try {
      localStorage.setItem(VIEWS_KEY, JSON.stringify(next))
    } catch {
      // Private mode: the view lives until reload, which is fine.
    }
  }, [])
  const hasFilters = Boolean(current.status || current.q || current.from || current.to)

  return (
    <div className="btn-row" data-hook="saved-views">
      {views.map((view) => (
        <span className="inline" key={view.name}>
          <Button size="sm" variant="outline" onClick={() => onApply(view.search)}>
            <Bookmark />
            {view.name}
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={`${copy.orders.deleteView}: ${view.name}`}
            onClick={() => persist(views.filter((v) => v.name !== view.name))}
          >
            <Trash />
          </Button>
        </span>
      ))}
      {hasFilters ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            const name = window.prompt(copy.orders.saveViewPrompt)?.trim()
            if (!name) return
            persist([...views.filter((v) => v.name !== name), { name, search: current }])
          }}
        >
          <Plus />
          {copy.orders.saveView}
        </Button>
      ) : views.length === 0 ? (
        <span className="muted">{copy.orders.noViews}</span>
      ) : null}
    </div>
  )
}
