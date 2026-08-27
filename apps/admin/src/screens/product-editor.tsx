import type { SizeChart } from "@arthen/contracts"
import {
  Button,
  Checkbox,
  Field,
  IconClose,
  Input,
  Select,
  Skeleton,
  Textarea,
  toast,
} from "@arthen/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate, useParams } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { MediaPicker, type MediaRow } from "@/components/MediaPicker"
import { ConfirmButton, LoadError, ScreenHeader, SortableList } from "@/components/shared"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { minorToBaht, parseBahtToMinor } from "@/lib/format"
import { mediaUrl } from "@/lib/image"

interface VariantRow {
  id: string
  sku: string
  size: string
  color: string | null
  priceMinor: number | null
  quota: number | null
  claimed: number
  stock: number
  reserved: number
  weightGrams: number
  isActive: boolean
  sortOrder: number
}

interface ImageRow {
  id: string
  r2Key: string
  alt: string
  width: number
  height: number
  variantColor: string | null
}

interface ProductPayloadRow {
  product: {
    id: string
    slug: string
    name: string
    subtitle: string | null
    description: string
    story: string | null
    material: string | null
    careInstructions: string | null
    sellingMode: "preorder" | "stocked"
    status: "draft" | "active" | "archived"
    currency: string
    priceMinor: number
    compareAtMinor: number | null
    shippingMinor: number
    sizeChart: SizeChart | null
    preorderOpensAt: string | null
    preorderClosesAt: string | null
    estimatedShipDate: string | null
    minQuantity: number | null
    sortOrder: number
    isFeatured: boolean
    seoTitle: string | null
    seoDescription: string | null
  }
  variants: VariantRow[]
  images: ImageRow[]
}

interface FormState {
  slug: string
  name: string
  subtitle: string
  description: string
  story: string
  material: string
  careInstructions: string
  sellingMode: "preorder" | "stocked"
  status: "draft" | "active" | "archived"
  price: string
  compareAt: string
  shipping: string
  preorderOpensAt: string
  preorderClosesAt: string
  estimatedShipDate: string
  minQuantity: string
  isFeatured: boolean
  seoTitle: string
  seoDescription: string
  sizeChart: SizeChart | null
}

const EMPTY_FORM: FormState = {
  slug: "",
  name: "",
  subtitle: "",
  description: "",
  story: "",
  material: "",
  careInstructions: "",
  sellingMode: "preorder",
  status: "draft",
  price: "",
  compareAt: "",
  shipping: "50.00",
  preorderOpensAt: "",
  preorderClosesAt: "",
  estimatedShipDate: "",
  minQuantity: "",
  isFeatured: false,
  seoTitle: "",
  seoDescription: "",
  sizeChart: null,
}

const toLocalInput = (iso: string | null): string => (iso ? iso.slice(0, 16) : "")
const fromLocalInput = (value: string): string | null =>
  value ? new Date(value).toISOString() : null

export function ProductEditorScreen() {
  const { productId } = useParams({ from: "/products/$productId" })
  const isNew = productId === "new"
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const existing = useQuery({
    queryKey: ["admin-product", productId],
    queryFn: () => api.get<ProductPayloadRow>(`/v1/admin/products/${productId}`),
    enabled: !isNew,
  })

  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  useEffect(() => {
    const p = existing.data?.product
    if (!p) return
    setForm({
      slug: p.slug,
      name: p.name,
      subtitle: p.subtitle ?? "",
      description: p.description,
      story: p.story ?? "",
      material: p.material ?? "",
      careInstructions: p.careInstructions ?? "",
      sellingMode: p.sellingMode,
      status: p.status,
      price: minorToBaht(p.priceMinor),
      compareAt: minorToBaht(p.compareAtMinor),
      shipping: minorToBaht(p.shippingMinor),
      preorderOpensAt: toLocalInput(p.preorderOpensAt),
      preorderClosesAt: toLocalInput(p.preorderClosesAt),
      estimatedShipDate: p.estimatedShipDate ?? "",
      minQuantity: p.minQuantity !== null ? String(p.minQuantity) : "",
      isFeatured: p.isFeatured,
      seoTitle: p.seoTitle ?? "",
      seoDescription: p.seoDescription ?? "",
      sizeChart: p.sizeChart,
    })
  }, [existing.data])

  const save = useMutation({
    mutationFn: () => {
      const priceMinor = parseBahtToMinor(form.price)
      if (!priceMinor || priceMinor <= 0) throw new Error(`${copy.products.price}: invalid`)
      const payload = {
        slug: form.slug,
        name: form.name,
        subtitle: form.subtitle || null,
        description: form.description,
        story: form.story || null,
        material: form.material || null,
        careInstructions: form.careInstructions || null,
        sellingMode: form.sellingMode,
        status: form.status,
        currency: "THB",
        priceMinor,
        compareAtMinor: parseBahtToMinor(form.compareAt),
        shippingMinor: parseBahtToMinor(form.shipping) ?? 0,
        sizeChart: form.sizeChart,
        preorderOpensAt: fromLocalInput(form.preorderOpensAt),
        preorderClosesAt: fromLocalInput(form.preorderClosesAt),
        estimatedShipDate: form.estimatedShipDate || null,
        minQuantity: form.minQuantity ? Number(form.minQuantity) : null,
        sortOrder: existing.data?.product.sortOrder ?? 0,
        isFeatured: form.isFeatured,
        seoTitle: form.seoTitle || null,
        seoDescription: form.seoDescription || null,
      }
      return isNew
        ? api.post<{ id: string }>("/v1/admin/products", payload)
        : api.patch<{ id: string }>(`/v1/admin/products/${productId}`, payload)
    },
    onSuccess: (row) => {
      toast(copy.common.saved)
      queryClient.invalidateQueries({ queryKey: ["admin-products"] })
      queryClient.invalidateQueries({ queryKey: ["admin-product"] })
      if (isNew) navigate({ to: "/products/$productId", params: { productId: row.id } })
    },
    onError: (error) => toast(error.message, "error"),
  })

  if (!isNew && existing.isPending) {
    return (
      <div className="adm-screen" aria-busy="true">
        <Skeleton width="20rem" height="2rem" />
        <Skeleton height="24rem" />
      </div>
    )
  }
  if (!isNew && existing.isError) {
    return (
      <div className="adm-screen">
        <LoadError retry={() => existing.refetch()} />
      </div>
    )
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  return (
    <div className="adm-screen" data-hook="product-editor">
      <ScreenHeader title={isNew ? copy.products.newProduct : form.name || copy.products.title}>
        <Button loading={save.isPending} onClick={() => save.mutate()}>
          {copy.common.save}
        </Button>
      </ScreenHeader>

      <div className="adm-editor-grid">
        <section className="adm-panel adm-form">
          <Field label={copy.products.name} required>
            {(props) => (
              <Input {...props} value={form.name} onChange={(e) => set("name", e.target.value)} />
            )}
          </Field>
          <div className="adm-form-row">
            <Field label={copy.products.slug} required>
              {(props) => (
                <Input {...props} value={form.slug} onChange={(e) => set("slug", e.target.value)} />
              )}
            </Field>
            <Field label={copy.products.statusHeader}>
              {(props) => (
                <Select
                  {...props}
                  value={form.status}
                  onChange={(e) => set("status", e.target.value as FormState["status"])}
                >
                  <option value="draft">{copy.common.draft}</option>
                  <option value="active">{copy.common.published}</option>
                  <option value="archived">{copy.products.archive}</option>
                </Select>
              )}
            </Field>
          </div>
          <Field label={copy.products.subtitle}>
            {(props) => (
              <Input
                {...props}
                value={form.subtitle}
                onChange={(e) => set("subtitle", e.target.value)}
              />
            )}
          </Field>
          <Field label={copy.products.description} required>
            {(props) => (
              <Textarea
                {...props}
                rows={6}
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
              />
            )}
          </Field>
          <Field label={copy.products.story}>
            {(props) => (
              <Textarea
                {...props}
                rows={4}
                value={form.story}
                onChange={(e) => set("story", e.target.value)}
              />
            )}
          </Field>
          <div className="adm-form-row">
            <Field label={copy.products.material}>
              {(props) => (
                <Textarea
                  {...props}
                  rows={3}
                  value={form.material}
                  onChange={(e) => set("material", e.target.value)}
                />
              )}
            </Field>
            <Field label={copy.products.care}>
              {(props) => (
                <Textarea
                  {...props}
                  rows={3}
                  value={form.careInstructions}
                  onChange={(e) => set("careInstructions", e.target.value)}
                />
              )}
            </Field>
          </div>
        </section>

        <section className="adm-panel adm-form">
          <div className="adm-form-row">
            <Field label={copy.products.sellingMode}>
              {(props) => (
                <Select
                  {...props}
                  value={form.sellingMode}
                  onChange={(e) => set("sellingMode", e.target.value as FormState["sellingMode"])}
                >
                  <option value="preorder">{copy.products.preorder}</option>
                  <option value="stocked">{copy.products.stocked}</option>
                </Select>
              )}
            </Field>
            <Checkbox
              label={copy.products.isFeatured}
              checked={form.isFeatured}
              onChange={(e) => set("isFeatured", e.target.checked)}
            />
          </div>
          <div className="adm-form-row">
            <Field label={copy.products.price} required>
              {(props) => (
                <Input
                  {...props}
                  inputMode="decimal"
                  value={form.price}
                  onChange={(e) => set("price", e.target.value)}
                />
              )}
            </Field>
            <Field label={copy.products.compareAt}>
              {(props) => (
                <Input
                  {...props}
                  inputMode="decimal"
                  value={form.compareAt}
                  onChange={(e) => set("compareAt", e.target.value)}
                />
              )}
            </Field>
            <Field label={copy.products.shippingFee}>
              {(props) => (
                <Input
                  {...props}
                  inputMode="decimal"
                  value={form.shipping}
                  onChange={(e) => set("shipping", e.target.value)}
                />
              )}
            </Field>
          </div>
          {form.sellingMode === "preorder" ? (
            <>
              <div className="adm-form-row">
                <Field label={copy.products.preorderOpens}>
                  {(props) => (
                    <Input
                      {...props}
                      type="datetime-local"
                      value={form.preorderOpensAt}
                      onChange={(e) => set("preorderOpensAt", e.target.value)}
                    />
                  )}
                </Field>
                <Field label={copy.products.preorderCloses}>
                  {(props) => (
                    <Input
                      {...props}
                      type="datetime-local"
                      value={form.preorderClosesAt}
                      onChange={(e) => set("preorderClosesAt", e.target.value)}
                    />
                  )}
                </Field>
              </div>
              <div className="adm-form-row">
                <Field label={copy.products.estimatedShip}>
                  {(props) => (
                    <Input
                      {...props}
                      type="date"
                      value={form.estimatedShipDate}
                      onChange={(e) => set("estimatedShipDate", e.target.value)}
                    />
                  )}
                </Field>
                <Field label={copy.products.minQuantity}>
                  {(props) => (
                    <Input
                      {...props}
                      inputMode="numeric"
                      value={form.minQuantity}
                      onChange={(e) => set("minQuantity", e.target.value.replace(/\D/g, ""))}
                    />
                  )}
                </Field>
              </div>
            </>
          ) : null}
          <Field label={copy.products.seoTitle}>
            {(props) => (
              <Input
                {...props}
                value={form.seoTitle}
                onChange={(e) => set("seoTitle", e.target.value)}
              />
            )}
          </Field>
          <Field label={copy.products.seoDescription}>
            {(props) => (
              <Textarea
                {...props}
                rows={2}
                value={form.seoDescription}
                onChange={(e) => set("seoDescription", e.target.value)}
              />
            )}
          </Field>
        </section>
      </div>

      {isNew ? (
        <p className="adm-muted">{copy.products.saveFirst}</p>
      ) : (
        <>
          <VariantsPanel productId={productId} variants={existing.data?.variants ?? []} />
          <ImagesPanel productId={productId} images={existing.data?.images ?? []} />
          <SizeChartPanel chart={form.sizeChart} onChange={(chart) => set("sizeChart", chart)} />
        </>
      )}
    </div>
  )
}

// ── Variants matrix ─────────────────────────────────────────────────

function VariantsPanel({ productId, variants }: { productId: string; variants: VariantRow[] }) {
  const queryClient = useQueryClient()
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-product", productId] })
    queryClient.invalidateQueries({ queryKey: ["admin-products"] })
  }

  const saveRow = useMutation({
    mutationFn: (row: VariantRow) =>
      api.patch(`/v1/admin/variants/${row.id}`, {
        sku: row.sku,
        size: row.size,
        color: row.color,
        priceMinor: row.priceMinor,
        quota: row.quota,
        stock: row.stock,
        weightGrams: row.weightGrams,
        isActive: row.isActive,
        sortOrder: row.sortOrder,
      }),
    onSuccess: () => {
      toast(copy.common.saved)
      invalidate()
    },
    onError: (error) => toast(error.message, "error"),
  })
  const addRow = useMutation({
    mutationFn: () =>
      api.post(`/v1/admin/products/${productId}/variants`, {
        sku: `SKU-${Date.now().toString(36).toUpperCase()}`,
        size: "M",
        sortOrder: variants.length,
      }),
    onSuccess: invalidate,
    onError: (error) => toast(error.message, "error"),
  })
  const removeRow = useMutation({
    mutationFn: (id: string) => api.del(`/v1/admin/variants/${id}`),
    onSuccess: invalidate,
    onError: (error) => toast(error.message, "error"),
  })

  return (
    <section className="adm-panel" data-hook="variant-matrix">
      <div className="adm-panel-head">
        <h2 className="adm-panel-title">{copy.products.variants}</h2>
        <Button size="sm" variant="secondary" onClick={() => addRow.mutate()}>
          {copy.products.addVariant}
        </Button>
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table adm-table--editable">
          <thead>
            <tr>
              <th scope="col">{copy.products.sku}</th>
              <th scope="col">{copy.products.size}</th>
              <th scope="col">{copy.products.color}</th>
              <th scope="col">{copy.products.variantPrice}</th>
              <th scope="col">{copy.products.quota}</th>
              <th scope="col" className="adm-num">
                {copy.products.claimed}
              </th>
              <th scope="col">{copy.products.stock}</th>
              <th scope="col" className="adm-num">
                {copy.products.reserved}
              </th>
              <th scope="col">{copy.common.active}</th>
              <th scope="col">{copy.common.actions}</th>
            </tr>
          </thead>
          <tbody>
            {variants.map((variant) => (
              <VariantEditableRow
                key={variant.id}
                variant={variant}
                onSave={(row) => saveRow.mutate(row)}
                onDelete={() => removeRow.mutate(variant.id)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function VariantEditableRow({
  variant,
  onSave,
  onDelete,
}: {
  variant: VariantRow
  onSave: (row: VariantRow) => void
  onDelete: () => void
}) {
  const [row, setRow] = useState(variant)
  useEffect(() => setRow(variant), [variant])
  const dirty = JSON.stringify(row) !== JSON.stringify(variant)

  return (
    <tr data-dirty={dirty || undefined}>
      <td>
        <Input value={row.sku} onChange={(e) => setRow({ ...row, sku: e.target.value })} />
      </td>
      <td>
        <Input value={row.size} onChange={(e) => setRow({ ...row, size: e.target.value })} />
      </td>
      <td>
        <Input
          value={row.color ?? ""}
          onChange={(e) => setRow({ ...row, color: e.target.value || null })}
        />
      </td>
      <td>
        <Input
          inputMode="decimal"
          value={minorToBaht(row.priceMinor)}
          placeholder="inherit"
          onChange={(e) => setRow({ ...row, priceMinor: parseBahtToMinor(e.target.value) })}
        />
      </td>
      <td>
        <Input
          inputMode="numeric"
          value={row.quota === null ? "" : String(row.quota)}
          placeholder="∞"
          onChange={(e) =>
            setRow({ ...row, quota: e.target.value === "" ? null : Number(e.target.value) })
          }
        />
      </td>
      <td className="adm-num">{row.claimed}</td>
      <td>
        <Input
          inputMode="numeric"
          value={String(row.stock)}
          onChange={(e) => setRow({ ...row, stock: Number(e.target.value) || 0 })}
        />
      </td>
      <td className="adm-num">{row.reserved}</td>
      <td>
        <Checkbox
          label=""
          checked={row.isActive}
          onChange={(e) => setRow({ ...row, isActive: e.target.checked })}
        />
      </td>
      <td>
        <div className="adm-btn-row">
          <Button size="sm" disabled={!dirty} onClick={() => onSave(row)}>
            {copy.inventory.saveRow}
          </Button>
          <ConfirmButton
            label={<IconClose size={14} />}
            title={copy.common.confirmDeleteTitle}
            body={copy.common.confirmDeleteBody(row.sku)}
            variant="ghost"
            onConfirm={onDelete}
          />
        </div>
      </td>
    </tr>
  )
}

// ── Images ──────────────────────────────────────────────────────────

function ImagesPanel({ productId, images }: { productId: string; images: ImageRow[] }) {
  const queryClient = useQueryClient()
  const [rows, setRows] = useState(images)
  const [pickerOpen, setPickerOpen] = useState(false)
  useEffect(() => setRows(images), [images])

  const save = useMutation({
    mutationFn: (next: ImageRow[]) =>
      api.put(`/v1/admin/products/${productId}/images`, {
        images: next.map((image) => ({
          key: image.r2Key,
          alt: image.alt,
          width: image.width,
          height: image.height,
          blurhash: null,
          variantColor: image.variantColor,
        })),
      }),
    onSuccess: () => {
      toast(copy.common.saved)
      queryClient.invalidateQueries({ queryKey: ["admin-product", productId] })
    },
    onError: (error) => toast(error.message, "error"),
  })

  const commit = (next: ImageRow[]) => {
    setRows(next)
    save.mutate(next)
  }

  const addFromLibrary = (media: MediaRow) => {
    commit([
      ...rows,
      {
        id: `new-${Date.now()}`,
        r2Key: media.r2Key,
        alt: media.alt ?? media.filename,
        width: media.width ?? 1200,
        height: media.height ?? 1500,
        variantColor: null,
      },
    ])
  }

  return (
    <section className="adm-panel" data-hook="image-manager">
      <div className="adm-panel-head">
        <h2 className="adm-panel-title">{copy.products.images}</h2>
        <Button size="sm" variant="secondary" onClick={() => setPickerOpen(true)}>
          {copy.products.addImage}
        </Button>
      </div>
      <SortableList
        items={rows}
        onReorder={(ids) => {
          const byId = new Map(rows.map((row) => [row.id, row]))
          commit(ids.map((id) => byId.get(id)).filter((r): r is ImageRow => Boolean(r)))
        }}
        renderItem={(image) => (
          <div className="adm-image-row">
            <img src={mediaUrl(image.r2Key)} alt="" width={48} height={60} />
            <Input
              value={image.alt}
              aria-label={copy.products.alt}
              placeholder={copy.products.alt}
              onChange={(e) =>
                setRows(rows.map((r) => (r.id === image.id ? { ...r, alt: e.target.value } : r)))
              }
              onBlur={() => save.mutate(rows)}
            />
            <Input
              value={image.variantColor ?? ""}
              aria-label={copy.products.variantColor}
              placeholder={copy.products.variantColor}
              onChange={(e) =>
                setRows(
                  rows.map((r) =>
                    r.id === image.id ? { ...r, variantColor: e.target.value || null } : r,
                  ),
                )
              }
              onBlur={() => save.mutate(rows)}
            />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => commit(rows.filter((r) => r.id !== image.id))}
            >
              {copy.common.remove}
            </Button>
          </div>
        )}
      />
      <MediaPicker open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={addFromLibrary} />
    </section>
  )
}

// ── Size chart builder ──────────────────────────────────────────────

function SizeChartPanel({
  chart,
  onChange,
}: {
  chart: SizeChart | null
  onChange: (chart: SizeChart | null) => void
}) {
  const start = () =>
    onChange({
      columns: ["Size", "Waist (cm)"],
      rows: [{ label: "M", values: [""] }],
      note: "",
    })

  if (!chart) {
    return (
      <section className="adm-panel" data-hook="size-chart-builder">
        <div className="adm-panel-head">
          <h2 className="adm-panel-title">{copy.products.sizeChart}</h2>
          <Button size="sm" variant="secondary" onClick={start}>
            {copy.common.add}
          </Button>
        </div>
      </section>
    )
  }

  const setColumn = (index: number, value: string) => {
    const columns = [...chart.columns]
    columns[index] = value
    onChange({ ...chart, columns })
  }
  const addColumn = () =>
    onChange({
      ...chart,
      columns: [...chart.columns, "New (cm)"],
      rows: chart.rows.map((row) => ({ ...row, values: [...row.values, ""] })),
    })
  const addRow = () =>
    onChange({
      ...chart,
      rows: [...chart.rows, { label: "", values: chart.columns.slice(1).map(() => "") }],
    })

  return (
    <section className="adm-panel" data-hook="size-chart-builder">
      <div className="adm-panel-head">
        <h2 className="adm-panel-title">{copy.products.sizeChart}</h2>
        <div className="adm-btn-row">
          <Button size="sm" variant="secondary" onClick={addColumn}>
            {copy.products.addColumn}
          </Button>
          <Button size="sm" variant="secondary" onClick={addRow}>
            {copy.products.addRow}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
            {copy.common.remove}
          </Button>
        </div>
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table adm-table--editable">
          <thead>
            <tr>
              {chart.columns.map((column, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: columns are positional by design
                <th key={index} scope="col">
                  <Input value={column} onChange={(e) => setColumn(index, e.target.value)} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chart.rows.map((row, rowIndex) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional by design
              <tr key={rowIndex}>
                <td>
                  <Input
                    value={row.label}
                    onChange={(e) => {
                      const rows = [...chart.rows]
                      rows[rowIndex] = { ...row, label: e.target.value }
                      onChange({ ...chart, rows })
                    }}
                  />
                </td>
                {row.values.map((value, valueIndex) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: cells are positional by design
                  <td key={valueIndex}>
                    <Input
                      value={value}
                      onChange={(e) => {
                        const rows = [...chart.rows]
                        const values = [...row.values]
                        values[valueIndex] = e.target.value
                        rows[rowIndex] = { ...row, values }
                        onChange({ ...chart, rows })
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Field label={copy.products.chartNote}>
        {(props) => (
          <Textarea
            {...props}
            rows={2}
            value={chart.note ?? ""}
            onChange={(e) => onChange({ ...chart, note: e.target.value })}
          />
        )}
      </Field>
    </section>
  )
}
