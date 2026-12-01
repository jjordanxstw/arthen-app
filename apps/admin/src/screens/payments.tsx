import type { PaymentLedgerPage, PaymentLedgerRow } from "@arthen/contracts"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { Landmark, TriangleAlert } from "lucide-react"
import { useState } from "react"
import {
  Badge,
  DataTable,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Pagination,
  QueryView,
  Select,
  type SelectOption,
  Skeleton,
} from "@/components/ui"
import { copy } from "@/copy"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { api } from "@/lib/api"
import { formatDateTime, fromLocalInput, price } from "@/lib/format"
import { OrderStatusBadge, ProofBadge } from "./orders"

/**
 * Payments: the reconciliation view.
 *
 * Every SCB notification is an amount and a time, sometimes a name. This
 * screen answers "which order is that?": search by the exact amount, narrow
 * by time, then match the name on the order. Opening a row lands on the
 * order, where the slip is approved or the transfer is confirmed by hand.
 */

const PAGE_SIZE = 50

const STATE_OPTIONS: SelectOption[] = [
  { value: "all", label: copy.payments.allStates },
  ...(["review", "waiting", "paid", "expired", "cancelled"] as const).map((value) => ({
    value,
    label: copy.payments.states[value] ?? value,
  })),
]

/** "890", "890.50", "1,290" — the same rule the API enforces. */
const AMOUNT_RE = /^\d{1,7}(\.\d{1,2})?$/

/** Which timestamp `activityAt` came from, so the owner knows how much to trust it. */
function whenSource(row: PaymentLedgerRow): string {
  if (row.paidAtDeclared) return copy.payments.whenHint.declared
  if (row.proofUploadedAt) return copy.payments.whenHint.uploaded
  return copy.payments.whenHint.placed
}

const COLUMNS: ColumnDef<PaymentLedgerRow, unknown>[] = [
  {
    id: "when",
    header: copy.payments.when,
    cell: ({ row }) => (
      <div className="stack stack--tight">
        <span>{formatDateTime(row.original.activityAt)}</span>
        <span className="muted text-xs">{whenSource(row.original)}</span>
      </div>
    ),
    meta: { className: "shrink" },
  },
  {
    id: "amount",
    header: copy.payments.amount,
    cell: ({ row }) => <span className="mono">{price(row.original.amount)}</span>,
    meta: { numeric: true },
  },
  {
    id: "order",
    header: copy.payments.order,
    cell: ({ row }) => (
      <Link to="/orders" search={{ page: 1, selected: row.original.orderId }} className="link mono">
        {row.original.orderNumber}
      </Link>
    ),
    meta: { className: "shrink" },
  },
  {
    id: "name",
    header: copy.payments.name,
    cell: ({ row }) => (
      <div className="stack stack--tight">
        <span>{row.original.recipient}</span>
        <span className="muted text-xs">{row.original.email}</span>
      </div>
    ),
  },
  {
    id: "status",
    header: copy.payments.state,
    cell: ({ row }) => <OrderStatusBadge status={row.original.orderStatus} />,
  },
  {
    id: "slip",
    header: copy.payments.slip,
    cell: ({ row }) => {
      const { amount, declaredAmount } = row.original
      // What the customer typed next to the slip, when it is not what the order
      // costs: the first thing to check against the bank.
      const mismatch = declaredAmount !== null && declaredAmount.amountMinor !== amount.amountMinor
      return (
        <div className="stack stack--tight">
          <ProofBadge status={row.original.proofStatus} />
          {mismatch && declaredAmount ? (
            <Badge tone="danger">
              <TriangleAlert />
              {copy.payments.slipSays(price(declaredAmount))}
            </Badge>
          ) : null}
          {row.original.rejections > 0 ? (
            <span className="muted text-xs">
              {copy.orders.rejectionsSoFar(row.original.rejections)}
            </span>
          ) : null}
        </div>
      )
    },
  },
  {
    id: "reference",
    header: copy.payments.reference,
    cell: ({ row }) =>
      row.original.manualReference ? (
        <span className="text-xs">{row.original.manualReference}</span>
      ) : (
        <span className="muted">{copy.common.none}</span>
      ),
  },
]

export function PaymentsScreen() {
  const [page, setPage] = useState(1)
  const [amountInput, setAmountInput] = useState("")
  const [state, setState] = useState("all")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const amount = useDebouncedValue(amountInput.trim().replace(/,/g, ""), 300)
  const amountValid = amount === "" || AMOUNT_RE.test(amount)

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
  if (amount && amountValid) params.set("amount", amount)
  if (state !== "all") params.set("state", state)
  const fromIso = fromLocalInput(from)
  const toIso = fromLocalInput(to)
  if (fromIso) params.set("from", fromIso)
  if (toIso) params.set("to", toIso)
  const filtered = Boolean(amount || state !== "all" || from || to)

  const query = useQuery({
    queryKey: ["payments", params.toString()],
    queryFn: () => api.get<PaymentLedgerPage>(`/v1/admin/payments?${params}`),
    enabled: amountValid,
  })

  const resetPage = () => setPage(1)

  return (
    <div className="screen" data-hook="payments">
      <PageHeader title={copy.payments.title} description={copy.payments.subtitle} />
      <p className="muted">{copy.payments.howTo}</p>

      <div className="filters">
        <Field
          label={copy.payments.amount}
          error={amountValid ? undefined : copy.payments.amountInvalid}
        >
          <Input
            inputMode="decimal"
            mono
            value={amountInput}
            placeholder={copy.payments.amountPlaceholder}
            onChange={(e) => {
              setAmountInput(e.target.value)
              resetPage()
            }}
          />
        </Field>
        <Field label={copy.payments.state}>
          <Select
            options={STATE_OPTIONS}
            value={state}
            onValueChange={(value) => {
              setState(value)
              resetPage()
            }}
          />
        </Field>
        <Field label={copy.payments.from}>
          <Input
            type="datetime-local"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value)
              resetPage()
            }}
          />
        </Field>
        <Field label={copy.payments.to}>
          <Input
            type="datetime-local"
            value={to}
            onChange={(e) => {
              setTo(e.target.value)
              resetPage()
            }}
          />
        </Field>
      </div>

      <QueryView query={query} skeleton={<Skeleton height="24rem" />}>
        {(data) =>
          data.total === 0 && !filtered ? (
            <EmptyState
              icon={<Landmark />}
              title={copy.payments.empty}
              description={copy.payments.emptyHint}
            />
          ) : (
            <>
              <DataTable
                columns={COLUMNS}
                data={data.items}
                getRowId={(row) => row.paymentId}
                emptyMessage={copy.payments.noMatches}
              />
              <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={setPage} />
            </>
          )
        }
      </QueryView>
    </div>
  )
}
