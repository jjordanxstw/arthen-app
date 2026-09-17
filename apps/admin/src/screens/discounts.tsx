import type { DiscountRow } from "@arthen/contracts"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Pencil, Plus, Tag, Trash } from "lucide-react"
import { useState } from "react"
import {
  Badge,
  type BadgeTone,
  Button,
  DataTable,
  Dialog,
  DialogContent,
  DropdownMenuItem,
  EmptyState,
  Field,
  Form,
  FormRow,
  Input,
  PageHeader,
  QueryView,
  RowActions,
  Select,
  type SelectOption,
  Skeleton,
  Switch,
  Textarea,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { formatDate, minorToBaht, parseBahtToMinor, price } from "@/lib/format"

type Kind = DiscountRow["kind"]

const KIND_OPTIONS: SelectOption[] = [
  { value: "percentage", label: copy.discounts.kinds.percentage },
  { value: "fixed", label: copy.discounts.kinds.fixed },
  { value: "free_shipping", label: copy.discounts.kinds.free_shipping },
]

interface FormState {
  code: string
  kind: Kind
  /** As typed: a percentage for `percentage`, baht for `fixed`. */
  value: string
  minSubtotal: string
  maxRedemptions: string
  maxPerCustomer: string
  startsAt: string
  endsAt: string
  isActive: boolean
  note: string
}

const EMPTY: FormState = {
  code: "",
  kind: "percentage",
  value: "10",
  minSubtotal: "0",
  maxRedemptions: "",
  maxPerCustomer: "",
  startsAt: "",
  endsAt: "",
  isActive: true,
  note: "",
}

const toForm = (row: DiscountRow): FormState => ({
  code: row.code,
  kind: row.kind,
  value: row.kind === "fixed" ? String(minorToBaht(row.value)) : String(row.value),
  minSubtotal: String(minorToBaht(row.minSubtotalMinor)),
  maxRedemptions: row.maxRedemptions === null ? "" : String(row.maxRedemptions),
  maxPerCustomer: row.maxPerCustomer === null ? "" : String(row.maxPerCustomer),
  startsAt: row.startsAt?.slice(0, 10) ?? "",
  endsAt: row.endsAt?.slice(0, 10) ?? "",
  isActive: row.isActive,
  note: row.note ?? "",
})

/** Bangkok midnight, so a code the owner set for "the 1st" starts on the 1st. */
const toInstant = (day: string): string | null =>
  day ? new Date(`${day}T00:00:00+07:00`).toISOString() : null

const toBody = (form: FormState) => ({
  code: form.code.trim(),
  kind: form.kind,
  value: form.kind === "fixed" ? parseBahtToMinor(form.value) : Number(form.value || 0),
  minSubtotalMinor: parseBahtToMinor(form.minSubtotal || "0"),
  maxRedemptions: form.maxRedemptions ? Number(form.maxRedemptions) : null,
  maxPerCustomer: form.maxPerCustomer ? Number(form.maxPerCustomer) : null,
  startsAt: toInstant(form.startsAt),
  endsAt: toInstant(form.endsAt),
  isActive: form.isActive,
  note: form.note || null,
})

/** What the code is actually doing right now, not just its `isActive` flag. */
function statusOf(row: DiscountRow, now = Date.now()): { label: string; tone: BadgeTone } {
  if (!row.isActive) return { label: copy.discounts.inactive, tone: "neutral" }
  if (row.endsAt && new Date(row.endsAt).getTime() <= now) {
    return { label: copy.discounts.expired, tone: "neutral" }
  }
  if (row.startsAt && new Date(row.startsAt).getTime() > now) {
    return { label: copy.discounts.scheduled, tone: "info" }
  }
  if (row.maxRedemptions !== null && row.redemptions >= row.maxRedemptions) {
    return { label: copy.discounts.exhausted, tone: "warn" }
  }
  return { label: copy.discounts.live, tone: "success" }
}

export function DiscountsScreen() {
  const client = useQueryClient()
  const [editing, setEditing] = useState<DiscountRow | null>(null)
  const [creating, setCreating] = useState(false)

  const query = useQuery({
    queryKey: ["discounts"],
    queryFn: () => api.get<{ items: DiscountRow[] }>("/v1/admin/discounts"),
  })
  const invalidate = () => client.invalidateQueries({ queryKey: ["discounts"] })

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/v1/admin/discounts/${id}`),
    onSuccess: invalidate,
    onError: (error: Error) => toast(error.message, "error"),
  })

  const columns = [
    {
      id: "code",
      header: copy.discounts.code,
      cell: ({ row }: { row: { original: DiscountRow } }) => (
        <span className="mono">{row.original.code}</span>
      ),
    },
    {
      id: "kind",
      header: copy.discounts.kind,
      cell: ({ row }: { row: { original: DiscountRow } }) =>
        row.original.kind === "percentage"
          ? `${row.original.value}%`
          : row.original.kind === "fixed"
            ? `฿${minorToBaht(row.original.value)}`
            : copy.discounts.kinds.free_shipping,
    },
    {
      id: "status",
      header: copy.discounts.status,
      cell: ({ row }: { row: { original: DiscountRow } }) => {
        const status = statusOf(row.original)
        return <Badge tone={status.tone}>{status.label}</Badge>
      },
    },
    {
      id: "used",
      header: copy.discounts.used,
      cell: ({ row }: { row: { original: DiscountRow } }) =>
        `${row.original.redemptions} / ${row.original.maxRedemptions ?? copy.discounts.unlimited}`,
      meta: { numeric: true },
    },
    {
      id: "saved",
      header: copy.discounts.saved,
      cell: ({ row }: { row: { original: DiscountRow } }) =>
        row.original.saved ? price(row.original.saved) : copy.common.none,
      meta: { numeric: true },
    },
    {
      id: "ends",
      header: copy.discounts.endsAt,
      cell: ({ row }: { row: { original: DiscountRow } }) =>
        row.original.endsAt ? formatDate(row.original.endsAt) : copy.common.none,
      meta: { numeric: true },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }: { row: { original: DiscountRow } }) => (
        <RowActions label={`${copy.common.moreActions}: ${row.original.code}`}>
          <DropdownMenuItem icon={<Pencil />} onSelect={() => setEditing(row.original)}>
            {copy.common.edit}
          </DropdownMenuItem>
          <DropdownMenuItem
            icon={<Trash />}
            tone="danger"
            onSelect={() => remove.mutate(row.original.id)}
          >
            {copy.common.delete}
          </DropdownMenuItem>
        </RowActions>
      ),
      meta: { className: "shrink" },
    },
  ]

  return (
    <div className="screen" data-hook="discounts">
      <PageHeader
        title={copy.discounts.title}
        description={copy.discounts.subtitle}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus />
            {copy.discounts.newCode}
          </Button>
        }
      />

      <QueryView query={query} skeleton={<Skeleton height="24rem" />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState
              icon={<Tag />}
              title={copy.discounts.empty}
              description={copy.discounts.emptyHint}
              action={
                <Button onClick={() => setCreating(true)}>
                  <Plus />
                  {copy.discounts.newCode}
                </Button>
              }
            />
          ) : (
            <DataTable
              columns={columns}
              data={data.items}
              getRowId={(row) => row.id}
              emptyMessage={copy.discounts.empty}
            />
          )
        }
      </QueryView>

      {creating || editing ? (
        <DiscountDialog
          row={editing}
          onClose={() => {
            setCreating(false)
            setEditing(null)
          }}
          onSaved={invalidate}
        />
      ) : null}
    </div>
  )
}

function DiscountDialog({
  row,
  onClose,
  onSaved,
}: {
  row: DiscountRow | null
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState<FormState>(row ? toForm(row) : EMPTY)
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const save = useMutation({
    mutationFn: () =>
      row
        ? api.patch(`/v1/admin/discounts/${row.id}`, toBody(form))
        : api.post("/v1/admin/discounts", toBody(form)),
    onSuccess: () => {
      toast(copy.common.saved)
      onSaved()
      onClose()
    },
    onError: (error: Error) => toast(error.message, "error"),
  })

  const valueHint =
    form.kind === "percentage"
      ? copy.discounts.percentHint
      : form.kind === "fixed"
        ? copy.discounts.fixedHint
        : copy.discounts.freeShippingHint

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={row ? copy.discounts.editCode : copy.discounts.newCode}
        aria-describedby={undefined}
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              {copy.common.cancel}
            </Button>
            <Button
              loading={save.isPending}
              disabled={!form.code.trim()}
              onClick={() => save.mutate()}
            >
              {copy.common.save}
            </Button>
          </>
        }
      >
        <Form>
          <FormRow>
            <Field label={copy.discounts.code} hint={copy.discounts.codeHint}>
              <Input
                mono
                value={form.code}
                onChange={(e) => set("code", e.target.value.toUpperCase())}
              />
            </Field>
            <Field label={copy.discounts.kind}>
              <Select
                options={KIND_OPTIONS}
                value={form.kind}
                onValueChange={(value) => set("kind", value as Kind)}
              />
            </Field>
          </FormRow>

          {/* Free shipping has no amount to set — the postage is the amount. */}
          {form.kind !== "free_shipping" ? (
            <Field label={copy.discounts.value} hint={valueHint}>
              <Input
                type="number"
                min={1}
                value={form.value}
                onChange={(e) => set("value", e.target.value)}
              />
            </Field>
          ) : (
            <p className="muted">{valueHint}</p>
          )}

          <FormRow>
            <Field label={copy.discounts.minSubtotal} hint={copy.discounts.minSubtotalHint}>
              <Input
                type="number"
                min={0}
                value={form.minSubtotal}
                onChange={(e) => set("minSubtotal", e.target.value)}
              />
            </Field>
            <Field label={copy.discounts.maxRedemptions} hint={copy.discounts.maxRedemptionsHint}>
              <Input
                type="number"
                min={1}
                value={form.maxRedemptions}
                onChange={(e) => set("maxRedemptions", e.target.value)}
              />
            </Field>
            <Field label={copy.discounts.maxPerCustomer} hint={copy.discounts.maxPerCustomerHint}>
              <Input
                type="number"
                min={1}
                value={form.maxPerCustomer}
                onChange={(e) => set("maxPerCustomer", e.target.value)}
              />
            </Field>
          </FormRow>

          <FormRow>
            <Field label={copy.discounts.startsAt}>
              <Input
                type="date"
                value={form.startsAt}
                onChange={(e) => set("startsAt", e.target.value)}
              />
            </Field>
            <Field label={copy.discounts.endsAt}>
              <Input
                type="date"
                value={form.endsAt}
                onChange={(e) => set("endsAt", e.target.value)}
              />
            </Field>
          </FormRow>

          <Field label={copy.discounts.note} hint={copy.discounts.noteHint}>
            <Textarea rows={2} value={form.note} onChange={(e) => set("note", e.target.value)} />
          </Field>

          <Switch
            label={copy.discounts.active}
            checked={form.isActive}
            onCheckedChange={(checked) => set("isActive", checked)}
          />
        </Form>
      </DialogContent>
    </Dialog>
  )
}
