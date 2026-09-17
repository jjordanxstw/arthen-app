import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Search } from "lucide-react"
import { useEffect, useState } from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  DataTable,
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
  TableSkeleton,
  Textarea,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { api } from "@/lib/api"
import { formatDateTime } from "@/lib/format"
import { InventoryImport } from "./inventory-import"

interface InventoryVariant {
  id: string
  sku: string
  size: string
  color: string | null
  quota: number | null
  claimed: number
  stock: number
  reserved: number
  isActive: boolean
  productName: string
  sellingMode: "preorder" | "stocked"
}

type CounterMode = "quota" | "stock"

interface Movement {
  id: string
  delta: number
  mode: CounterMode
  reason: string
  refType: string | null
  note: string | null
  createdAt: string
  sku: string
  size: string
  productName: string
}

const MOVEMENTS_PAGE_SIZE = 25
const VARIANT_COLUMNS = 8

const MODE_LABEL: Record<CounterMode, string> = {
  quota: copy.products.quota,
  stock: copy.products.stock,
}

const MODE_OPTIONS: SelectOption[] = [
  { value: "quota", label: copy.inventory.quotaMode },
  { value: "stock", label: copy.inventory.stockMode },
]

const REASON_OPTIONS: SelectOption[] = Object.entries(copy.inventory.reasons).map(
  ([value, label]) => ({ value, label }),
)

const MOVEMENT_COLUMNS: ColumnDef<Movement, unknown>[] = [
  {
    id: "createdAt",
    header: copy.inventory.when,
    cell: ({ row }) => <span className="muted">{formatDateTime(row.original.createdAt)}</span>,
    meta: { className: "shrink" },
  },
  {
    id: "product",
    header: copy.inventory.product,
    cell: ({ row }) => `${row.original.productName} · ${row.original.size}`,
  },
  {
    id: "delta",
    header: copy.inventory.change,
    cell: ({ row }) => {
      const { delta } = row.original
      return (
        <span className="num" data-negative={delta < 0 || undefined}>
          {delta > 0 ? `+${delta}` : delta}
        </span>
      )
    },
    meta: { numeric: true },
  },
  {
    id: "mode",
    header: copy.inventory.mode,
    cell: ({ row }) => <Badge tone="neutral">{MODE_LABEL[row.original.mode]}</Badge>,
  },
  {
    id: "reason",
    header: copy.inventory.reason,
    cell: ({ row }) => copy.inventory.reasons[row.original.reason] ?? row.original.reason,
  },
  {
    id: "ref",
    header: copy.inventory.ref,
    cell: ({ row }) => (
      <span className="muted">
        {row.original.refType ?? copy.common.none}
        {row.original.note ? ` — ${row.original.note}` : ""}
      </span>
    ),
  },
]

const matchesTerm = (variant: InventoryVariant, term: string) =>
  term === "" ||
  [variant.productName, variant.sku, variant.size].some((value) =>
    value.toLowerCase().includes(term),
  )

export function InventoryScreen() {
  const queryClient = useQueryClient()
  const [adjusting, setAdjusting] = useState<InventoryVariant | null>(null)
  const [movementsPage, setMovementsPage] = useState(1)
  const [q, setQ] = useState("")
  const term = useDebouncedValue(q.trim().toLowerCase())

  const variants = useQuery({
    queryKey: ["inventory"],
    queryFn: () => api.get<{ items: InventoryVariant[] }>("/v1/admin/inventory"),
  })
  const movements = useQuery({
    queryKey: ["movements", movementsPage],
    queryFn: () =>
      api.get<{ items: Movement[]; total: number }>(
        `/v1/admin/inventory/movements?page=${movementsPage}&pageSize=${MOVEMENTS_PAGE_SIZE}`,
      ),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["inventory"] })
    queryClient.invalidateQueries({ queryKey: ["movements"] })
    queryClient.invalidateQueries({ queryKey: ["stats"] })
  }

  const inlineSave = useMutation({
    mutationFn: (input: { id: string; quota: number | null; stock: number }) =>
      api.post("/v1/admin/variants/bulk", { updates: [input] }),
    onSuccess: () => {
      toast(copy.common.saved)
      invalidate()
    },
    onError: (error) => toast(error.message, "error"),
  })

  return (
    <div className="screen" data-hook="inventory">
      <PageHeader
        title={copy.inventory.title}
        description={copy.inventory.subtitle}
        actions={<InventoryImport onDone={invalidate} />}
      />

      <div className="filters">
        <Field label={copy.common.search} className="filters__grow">
          <Input
            type="search"
            leadingIcon={<Search />}
            placeholder={copy.inventory.searchPlaceholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </Field>
      </div>

      <Card flush>
        <CardContent>
          <QueryView
            query={variants}
            skeleton={<TableSkeleton rows={8} columns={VARIANT_COLUMNS} />}
          >
            {(data) => {
              const visible = data.items.filter((variant) => matchesTerm(variant, term))
              return (
                <TableContainer>
                  <Table className="table--dense">
                    <TableHeader>
                      <TableRow>
                        <TableHead>{copy.inventory.product}</TableHead>
                        <TableHead>{copy.products.sku}</TableHead>
                        <TableHead>{copy.products.size}</TableHead>
                        <TableHead>{copy.products.quota}</TableHead>
                        <TableHead numeric>{copy.products.claimed}</TableHead>
                        <TableHead>{copy.products.stock}</TableHead>
                        <TableHead numeric>{copy.products.reserved}</TableHead>
                        <TableHead className="shrink">
                          <span className="sr-only">{copy.common.actions}</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visible.length === 0 ? (
                        <TableEmpty colSpan={VARIANT_COLUMNS}>
                          {data.items.length === 0
                            ? copy.common.emptyTable
                            : copy.inventory.noMatches}
                        </TableEmpty>
                      ) : (
                        visible.map((variant) => (
                          <InventoryRow
                            key={variant.id}
                            variant={variant}
                            saving={inlineSave.isPending && inlineSave.variables?.id === variant.id}
                            onSave={(quota, stock) =>
                              inlineSave.mutate({ id: variant.id, quota, stock })
                            }
                            onAdjust={() => setAdjusting(variant)}
                          />
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              )
            }}
          </QueryView>
        </CardContent>
      </Card>

      <Card flush>
        <CardHeader title={copy.inventory.movements} description={copy.inventory.movementsHint} />
        <CardContent>
          <QueryView query={movements} skeleton={<TableSkeleton rows={5} columns={6} />}>
            {(data) => (
              <>
                <DataTable
                  columns={MOVEMENT_COLUMNS}
                  data={data.items}
                  getRowId={(movement) => movement.id}
                  emptyMessage={copy.common.emptyTable}
                />
                {data.total > MOVEMENTS_PAGE_SIZE ? (
                  <CardFooter>
                    <Pagination
                      page={movementsPage}
                      pageSize={MOVEMENTS_PAGE_SIZE}
                      total={data.total}
                      onPage={setMovementsPage}
                    />
                  </CardFooter>
                ) : null}
              </>
            )}
          </QueryView>
        </CardContent>
      </Card>

      {adjusting ? (
        <AdjustDialog
          variant={adjusting}
          onClose={() => setAdjusting(null)}
          onSaved={() => {
            invalidate()
            setAdjusting(null)
          }}
        />
      ) : null}
    </div>
  )
}

function InventoryRow({
  variant,
  saving,
  onSave,
  onAdjust,
}: {
  variant: InventoryVariant
  saving: boolean
  onSave: (quota: number | null, stock: number) => void
  onAdjust: () => void
}) {
  const [quota, setQuota] = useState(variant.quota === null ? "" : String(variant.quota))
  const [stock, setStock] = useState(String(variant.stock))
  useEffect(() => {
    setQuota(variant.quota === null ? "" : String(variant.quota))
    setStock(String(variant.stock))
  }, [variant])
  const dirty =
    quota !== (variant.quota === null ? "" : String(variant.quota)) ||
    stock !== String(variant.stock)

  return (
    <TableRow data-dirty={dirty || undefined}>
      <TableCell>{variant.productName}</TableCell>
      <TableCell className="mono">{variant.sku}</TableCell>
      <TableCell>{variant.size}</TableCell>
      <TableCell>
        <Input
          size="sm"
          mono
          inputMode="numeric"
          aria-label={`${copy.products.quota} ${variant.sku}`}
          value={quota}
          placeholder="∞"
          onChange={(e) => setQuota(e.target.value.replace(/\D/g, ""))}
        />
      </TableCell>
      <TableCell numeric>{variant.claimed}</TableCell>
      <TableCell>
        <Input
          size="sm"
          mono
          inputMode="numeric"
          aria-label={`${copy.products.stock} ${variant.sku}`}
          value={stock}
          onChange={(e) => setStock(e.target.value.replace(/\D/g, ""))}
        />
      </TableCell>
      <TableCell numeric>{variant.reserved}</TableCell>
      <TableCell>
        <div className="btn-row">
          <Button
            size="sm"
            disabled={!dirty}
            loading={saving}
            onClick={() => onSave(quota === "" ? null : Number(quota), Number(stock) || 0)}
          >
            {copy.inventory.saveRow}
          </Button>
          <Button size="sm" variant="outline" onClick={onAdjust}>
            {copy.inventory.adjust}
          </Button>
        </div>
      </TableCell>
    </TableRow>
  )
}

function AdjustDialog({
  variant,
  onClose,
  onSaved,
}: {
  variant: InventoryVariant
  onClose: () => void
  onSaved: () => void
}) {
  const [mode, setMode] = useState<CounterMode>(
    variant.sellingMode === "preorder" ? "quota" : "stock",
  )
  const [delta, setDelta] = useState("")
  const [reason, setReason] = useState("restock")
  const [note, setNote] = useState("")

  const adjust = useMutation({
    mutationFn: () =>
      api.post("/v1/admin/inventory/adjust", {
        variantId: variant.id,
        mode,
        delta: Number(delta),
        reason,
        note: note || undefined,
      }),
    onSuccess: () => {
      toast(copy.common.saved)
      onSaved()
    },
    onError: (error) => toast(error.message, "error"),
  })

  const canSave = delta !== "" && Number.isFinite(Number(delta)) && Number(delta) !== 0
  const submit = () => {
    if (canSave && !adjust.isPending) adjust.mutate()
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        size="sm"
        title={`${copy.inventory.adjustTitle} — ${variant.sku}`}
        description={copy.inventory.adjustHint}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              {copy.common.cancel}
            </Button>
            <Button disabled={!canSave} loading={adjust.isPending} onClick={submit}>
              {copy.common.save}
            </Button>
          </>
        }
      >
        <Form onSubmit={submit}>
          <Field label={copy.inventory.mode}>
            <Select
              value={mode}
              onValueChange={(value) => setMode(value as CounterMode)}
              options={MODE_OPTIONS}
            />
          </Field>
          <Field label={copy.inventory.delta} required hint={copy.inventory.deltaHint}>
            <Input
              mono
              inputMode="numeric"
              value={delta}
              onChange={(e) => setDelta(e.target.value.replace(/[^\d-]/g, ""))}
            />
          </Field>
          <Field label={copy.inventory.reason}>
            <Select value={reason} onValueChange={setReason} options={REASON_OPTIONS} />
          </Field>
          <Field label={copy.inventory.note}>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
