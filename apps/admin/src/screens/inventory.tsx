import { Button, Dialog, Field, Input, Select, Skeleton, Textarea, toast } from "@arthen/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { LoadError, Pagination, ScreenHeader } from "@/components/shared"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { formatDateTime } from "@/lib/format"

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

interface Movement {
  id: string
  delta: number
  mode: "quota" | "stock"
  reason: string
  refType: string | null
  note: string | null
  createdAt: string
  sku: string
  size: string
  productName: string
}

export function InventoryScreen() {
  const queryClient = useQueryClient()
  const [adjusting, setAdjusting] = useState<InventoryVariant | null>(null)
  const [movementsPage, setMovementsPage] = useState(1)

  const variants = useQuery({
    queryKey: ["inventory"],
    queryFn: () => api.get<{ items: InventoryVariant[] }>("/v1/admin/inventory"),
  })
  const movements = useQuery({
    queryKey: ["movements", movementsPage],
    queryFn: () =>
      api.get<{ items: Movement[]; total: number }>(
        `/v1/admin/inventory/movements?page=${movementsPage}&pageSize=25`,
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
    <div className="adm-screen" data-hook="inventory">
      <ScreenHeader title={copy.inventory.title} />

      {variants.isPending ? (
        <Skeleton height="14rem" />
      ) : variants.isError ? (
        <LoadError retry={() => variants.refetch()} />
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table adm-table--editable">
            <thead>
              <tr>
                <th scope="col">{copy.inventory.product}</th>
                <th scope="col">{copy.products.sku}</th>
                <th scope="col">{copy.products.size}</th>
                <th scope="col">{copy.products.quota}</th>
                <th scope="col" className="adm-num">
                  {copy.products.claimed}
                </th>
                <th scope="col">{copy.products.stock}</th>
                <th scope="col" className="adm-num">
                  {copy.products.reserved}
                </th>
                <th scope="col">{copy.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {variants.data.items.map((variant) => (
                <InventoryRow
                  key={variant.id}
                  variant={variant}
                  onSave={(quota, stock) => inlineSave.mutate({ id: variant.id, quota, stock })}
                  onAdjust={() => setAdjusting(variant)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section className="adm-panel">
        <h2 className="adm-panel-title">{copy.inventory.movements}</h2>
        {movements.isPending ? (
          <Skeleton height="10rem" />
        ) : movements.isError ? (
          <LoadError retry={() => movements.refetch()} />
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th scope="col">{copy.inventory.when}</th>
                    <th scope="col">{copy.inventory.product}</th>
                    <th scope="col" className="adm-num">
                      {copy.inventory.change}
                    </th>
                    <th scope="col">{copy.inventory.mode}</th>
                    <th scope="col">{copy.inventory.reason}</th>
                    <th scope="col">{copy.inventory.ref}</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.data.items.map((movement) => (
                    <tr key={movement.id}>
                      <td>{formatDateTime(movement.createdAt)}</td>
                      <td>
                        {movement.productName} · {movement.size}
                      </td>
                      <td className="adm-num" data-negative={movement.delta < 0 || undefined}>
                        {movement.delta > 0 ? `+${movement.delta}` : movement.delta}
                      </td>
                      <td>{movement.mode}</td>
                      <td>{movement.reason}</td>
                      <td className="adm-muted">
                        {movement.refType ?? copy.common.none}
                        {movement.note ? ` — ${movement.note}` : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={movementsPage}
              pageSize={25}
              total={movements.data.total}
              onPage={setMovementsPage}
            />
          </>
        )}
      </section>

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
  onSave,
  onAdjust,
}: {
  variant: InventoryVariant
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
    <tr data-dirty={dirty || undefined}>
      <td>{variant.productName}</td>
      <td className="adm-mono">{variant.sku}</td>
      <td>{variant.size}</td>
      <td>
        <Input
          inputMode="numeric"
          value={quota}
          placeholder="∞"
          onChange={(e) => setQuota(e.target.value.replace(/\D/g, ""))}
        />
      </td>
      <td className="adm-num">{variant.claimed}</td>
      <td>
        <Input
          inputMode="numeric"
          value={stock}
          onChange={(e) => setStock(e.target.value.replace(/\D/g, ""))}
        />
      </td>
      <td className="adm-num">{variant.reserved}</td>
      <td>
        <div className="adm-btn-row">
          <Button
            size="sm"
            disabled={!dirty}
            onClick={() => onSave(quota === "" ? null : Number(quota), Number(stock) || 0)}
          >
            {copy.inventory.saveRow}
          </Button>
          <Button size="sm" variant="secondary" onClick={onAdjust}>
            {copy.inventory.adjust}
          </Button>
        </div>
      </td>
    </tr>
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
  const [mode, setMode] = useState<"quota" | "stock">(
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

  return (
    <Dialog open onClose={onClose} title={`${copy.inventory.adjustTitle} — ${variant.sku}`}>
      <div className="adm-form">
        <Field label={copy.inventory.mode}>
          {(props) => (
            <Select
              {...props}
              value={mode}
              onChange={(e) => setMode(e.target.value as "quota" | "stock")}
            >
              <option value="quota">{copy.inventory.quotaMode}</option>
              <option value="stock">{copy.inventory.stockMode}</option>
            </Select>
          )}
        </Field>
        <Field label={copy.inventory.delta} required hint="+5 adds capacity, −2 removes it">
          {(props) => (
            <Input
              {...props}
              inputMode="numeric"
              value={delta}
              onChange={(e) => setDelta(e.target.value.replace(/[^\d-]/g, ""))}
            />
          )}
        </Field>
        <Field label={copy.inventory.reason}>
          {(props) => (
            <Select {...props} value={reason} onChange={(e) => setReason(e.target.value)}>
              {Object.entries(copy.inventory.reasons).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={copy.inventory.note}>
          {(props) => (
            <Textarea {...props} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          )}
        </Field>
        <div className="adm-btn-row">
          <Button
            disabled={!delta || Number(delta) === 0}
            loading={adjust.isPending}
            onClick={() => adjust.mutate()}
          >
            {copy.common.save}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {copy.common.cancel}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
