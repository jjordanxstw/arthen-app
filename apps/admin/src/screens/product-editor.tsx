import type { SizeChart } from "@arthen/contracts"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate, useParams } from "@tanstack/react-router"
import { Plus, Save, Trash } from "lucide-react"
import { useEffect, useState } from "react"
import { MediaPicker } from "@/components/MediaPicker"
import {
  Badge,
  type BadgeTone,
  Button,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  ConfirmButton,
  DatePicker,
  DateTimePicker,
  Field,
  FormRow,
  Input,
  LoadError,
  PageHeader,
  Select,
  Skeleton,
  SortableList,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { useHotkey } from "@/hooks/use-hotkey"
import { bypassUnsavedGuard, useUnsavedChanges } from "@/hooks/use-unsaved-changes"
import { api } from "@/lib/api"
import { minorToBaht, parseBahtToMinor } from "@/lib/format"
import { mediaUrl } from "@/lib/image"
import { type MediaRow, productsQuery } from "@/queries"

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

type ProductStatus = "draft" | "active" | "archived"
type SellingMode = "preorder" | "stocked"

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
    sellingMode: SellingMode
    status: ProductStatus
    currency: string
    priceMinor: number
    compareAtMinor: number | null
    shippingMinor: number
    sizeChart: SizeChart | null
    preorderOpensAt: string | null
    preorderClosesAt: string | null
    publishAt: string | null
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
  sellingMode: SellingMode
  status: ProductStatus
  price: string
  compareAt: string
  shipping: string
  preorderOpensAt: string
  preorderClosesAt: string
  publishAt: string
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
  publishAt: "",
  estimatedShipDate: "",
  minQuantity: "",
  isFeatured: false,
  seoTitle: "",
  seoDescription: "",
  sizeChart: null,
}

const STATUS_TONE: Record<ProductStatus, BadgeTone> = {
  draft: "neutral",
  active: "success",
  archived: "danger",
}

const STATUS_OPTIONS = [
  { value: "draft", label: copy.common.draft },
  { value: "active", label: copy.common.published },
  { value: "archived", label: copy.products.archive },
]
const MODE_OPTIONS = [
  { value: "preorder", label: copy.products.preorder },
  { value: "stocked", label: copy.products.stocked },
]

const toLocalInput = (iso: string | null): string => (iso ? iso.slice(0, 16) : "")
const fromLocalInput = (value: string): string | null =>
  value ? new Date(value).toISOString() : null
const digitsOnly = (value: string) => value.replace(/\D/g, "")

const toForm = (p: ProductPayloadRow["product"]): FormState => ({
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
  publishAt: toLocalInput(p.publishAt),
  estimatedShipDate: p.estimatedShipDate ?? "",
  minQuantity: p.minQuantity !== null ? String(p.minQuantity) : "",
  isFeatured: p.isFeatured,
  seoTitle: p.seoTitle ?? "",
  seoDescription: p.seoDescription ?? "",
  sizeChart: p.sizeChart,
})

export function ProductEditorScreen() {
  const { productId } = useParams({ from: "/products/$productId" })
  const isNew = productId === "new"
  const existing = useQuery({
    queryKey: ["admin-product", productId],
    queryFn: () => api.get<ProductPayloadRow>(`/v1/admin/products/${productId}`),
    enabled: !isNew,
  })

  if (!isNew && existing.isPending) {
    return (
      <div className="screen" aria-busy="true">
        <Skeleton width="20rem" height="2rem" />
        <div className="editor">
          <Skeleton height="28rem" />
          <Skeleton height="20rem" />
        </div>
      </div>
    )
  }
  if (!isNew && existing.isError) {
    return (
      <div className="screen">
        <LoadError retry={() => existing.refetch()} />
      </div>
    )
  }
  // Keyed by id so navigating between products (or from "new") resets the form.
  return <ProductEditor key={productId} productId={productId} initial={existing.data ?? null} />
}

function ProductEditor({
  productId,
  initial,
}: {
  productId: string
  initial: ProductPayloadRow | null
}) {
  const isNew = initial === null
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // The form is the operator's working copy: it starts from the server row and
  // only the baseline moves on save, so a refetch never clobbers their edits.
  const [baseline, setBaseline] = useState<FormState>(() =>
    initial ? toForm(initial.product) : EMPTY_FORM,
  )
  const [form, setForm] = useState<FormState>(baseline)
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline)
  useUnsavedChanges(dirty)

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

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
        publishAt: fromLocalInput(form.publishAt),
        estimatedShipDate: form.estimatedShipDate || null,
        minQuantity: form.minQuantity ? Number(form.minQuantity) : null,
        sortOrder: initial?.product.sortOrder ?? 0,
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
      setBaseline(form)
      queryClient.invalidateQueries(productsQuery)
      queryClient.invalidateQueries({ queryKey: ["admin-product"] })
      if (isNew) {
        bypassUnsavedGuard()
        navigate({ to: "/products/$productId", params: { productId: row.id } })
      }
    },
    onError: (error) => toast(error.message, "error"),
  })

  const canSave = (dirty || isNew) && !save.isPending
  useHotkey("s", () => canSave && save.mutate(), { mod: true })

  return (
    <div className="screen" data-hook="product-editor">
      <PageHeader
        back={<Link to="/products">{copy.common.backTo(copy.products.title)}</Link>}
        title={isNew ? copy.products.newProduct : form.name || copy.products.editProduct}
        meta={
          dirty ? (
            <Badge tone="warn" dot>
              {copy.common.unsavedChanges}
            </Badge>
          ) : initial ? (
            <Badge tone={STATUS_TONE[initial.product.status]} dot>
              {copy.products.statusBadge[initial.product.status]}
            </Badge>
          ) : null
        }
        actions={
          <Button disabled={!canSave} loading={save.isPending} onClick={() => save.mutate()}>
            <Save />
            {copy.common.save}
          </Button>
        }
      />

      <div className="editor">
        <div className="editor__main">
          <Card>
            <CardHeader title={copy.products.sections.details} />
            <CardContent>
              <Field label={copy.products.name} required>
                <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
              </Field>
              <Field label={copy.products.slug} hint={copy.products.slugHint} required>
                <Input mono value={form.slug} onChange={(e) => set("slug", e.target.value)} />
              </Field>
              <Field label={copy.products.subtitle_}>
                <Input value={form.subtitle} onChange={(e) => set("subtitle", e.target.value)} />
              </Field>
              <Field label={copy.products.description} required>
                <Textarea
                  rows={8}
                  value={form.description}
                  onChange={(e) => set("description", e.target.value)}
                />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={copy.products.sections.content} />
            <CardContent>
              <Field label={copy.products.story}>
                <Textarea
                  rows={4}
                  value={form.story}
                  onChange={(e) => set("story", e.target.value)}
                />
              </Field>
              <FormRow>
                <Field label={copy.products.material}>
                  <Textarea
                    rows={3}
                    value={form.material}
                    onChange={(e) => set("material", e.target.value)}
                  />
                </Field>
                <Field label={copy.products.care}>
                  <Textarea
                    rows={3}
                    value={form.careInstructions}
                    onChange={(e) => set("careInstructions", e.target.value)}
                  />
                </Field>
              </FormRow>
            </CardContent>
          </Card>

          {isNew ? (
            <p className="muted">{copy.products.saveFirst}</p>
          ) : (
            <>
              <VariantsCard productId={productId} variants={initial.variants} />
              <ImagesCard productId={productId} images={initial.images} />
            </>
          )}
          <SizeChartCard chart={form.sizeChart} onChange={(chart) => set("sizeChart", chart)} />
        </div>

        <div className="editor__aside">
          <Card>
            <CardHeader title={copy.products.sections.visibility} />
            <CardContent>
              <Field label={copy.products.statusHeader}>
                <Select
                  value={form.status}
                  onValueChange={(value) => set("status", value as ProductStatus)}
                  options={STATUS_OPTIONS}
                />
              </Field>
              {form.status === "active" ? (
                <Field label={copy.products.publishAt} hint={copy.products.publishAtHint}>
                  <DateTimePicker
                    value={form.publishAt}
                    onChange={(value) => set("publishAt", value)}
                  />
                </Field>
              ) : null}
              <Field label={copy.products.sellingMode}>
                <Select
                  value={form.sellingMode}
                  onValueChange={(value) => set("sellingMode", value as SellingMode)}
                  options={MODE_OPTIONS}
                />
              </Field>
              <Switch
                label={copy.products.isFeatured}
                description={copy.products.isFeaturedHint}
                checked={form.isFeatured}
                onCheckedChange={(checked) => set("isFeatured", checked)}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={copy.products.sections.pricing} />
            <CardContent>
              <Field label={copy.products.price} required>
                <Input
                  mono
                  inputMode="decimal"
                  value={form.price}
                  onChange={(e) => set("price", e.target.value)}
                />
              </Field>
              <FormRow>
                <Field label={copy.products.compareAt}>
                  <Input
                    mono
                    inputMode="decimal"
                    value={form.compareAt}
                    onChange={(e) => set("compareAt", e.target.value)}
                  />
                </Field>
                <Field label={copy.products.shippingFee}>
                  <Input
                    mono
                    inputMode="decimal"
                    value={form.shipping}
                    onChange={(e) => set("shipping", e.target.value)}
                  />
                </Field>
              </FormRow>
            </CardContent>
          </Card>

          {form.sellingMode === "preorder" ? (
            <Card>
              <CardHeader title={copy.products.sections.schedule} />
              <CardContent>
                <Field label={copy.products.preorderOpens}>
                  <DateTimePicker
                    value={form.preorderOpensAt}
                    onChange={(value) => set("preorderOpensAt", value)}
                  />
                </Field>
                <Field label={copy.products.preorderCloses}>
                  <DateTimePicker
                    value={form.preorderClosesAt}
                    onChange={(value) => set("preorderClosesAt", value)}
                  />
                </Field>
                <Field label={copy.products.estimatedShip}>
                  <DatePicker
                    value={form.estimatedShipDate}
                    onChange={(value) => set("estimatedShipDate", value)}
                  />
                </Field>
                <Field label={copy.products.minQuantity}>
                  <Input
                    mono
                    inputMode="numeric"
                    value={form.minQuantity}
                    onChange={(e) => set("minQuantity", digitsOnly(e.target.value))}
                  />
                </Field>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader title={copy.products.sections.seo} />
            <CardContent>
              <Field label={copy.products.seoTitle} hint={copy.products.seoTitleHint}>
                <Input value={form.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} />
              </Field>
              <Field label={copy.products.seoDescription}>
                <Textarea
                  rows={2}
                  value={form.seoDescription}
                  onChange={(e) => set("seoDescription", e.target.value)}
                />
              </Field>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

// ── Variants matrix ─────────────────────────────────────────────────

function VariantsCard({ productId, variants }: { productId: string; variants: VariantRow[] }) {
  const queryClient = useQueryClient()
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-product", productId] })
    queryClient.invalidateQueries(productsQuery)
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
    <Card flush data-hook="variant-matrix">
      <CardHeader
        title={copy.products.variants}
        description={copy.products.variantsHint}
        actions={
          <Button
            size="sm"
            variant="secondary"
            loading={addRow.isPending}
            onClick={() => addRow.mutate()}
          >
            <Plus />
            {copy.products.addVariant}
          </Button>
        }
      />
      <CardContent>
        {variants.length === 0 ? (
          <p className="card__empty">{copy.products.noVariants}</p>
        ) : (
          <TableContainer>
            <Table className="table--dense">
              <TableHeader>
                <TableRow>
                  <TableHead>{copy.products.sku}</TableHead>
                  <TableHead>{copy.products.size}</TableHead>
                  <TableHead>{copy.products.color}</TableHead>
                  <TableHead>{copy.products.variantPrice}</TableHead>
                  <TableHead>{copy.products.quota}</TableHead>
                  <TableHead numeric>{copy.products.claimed}</TableHead>
                  <TableHead>{copy.products.stock}</TableHead>
                  <TableHead numeric>{copy.products.reserved}</TableHead>
                  <TableHead>{copy.common.active}</TableHead>
                  <TableHead className="shrink">
                    <span className="sr-only">{copy.common.actions}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {variants.map((variant) => (
                  <VariantEditableRow
                    key={variant.id}
                    variant={variant}
                    saving={saveRow.isPending && saveRow.variables?.id === variant.id}
                    onSave={(row) => saveRow.mutate(row)}
                    onDelete={() => removeRow.mutateAsync(variant.id)}
                  />
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </CardContent>
    </Card>
  )
}

function VariantEditableRow({
  variant,
  saving,
  onSave,
  onDelete,
}: {
  variant: VariantRow
  saving: boolean
  onSave: (row: VariantRow) => void
  onDelete: () => Promise<unknown>
}) {
  const [row, setRow] = useState(variant)
  useEffect(() => setRow(variant), [variant])
  const dirty = JSON.stringify(row) !== JSON.stringify(variant)
  const patch = (changes: Partial<VariantRow>) => setRow((current) => ({ ...current, ...changes }))

  return (
    <TableRow data-dirty={dirty || undefined}>
      <TableCell>
        <Input
          size="sm"
          mono
          className="input--wide"
          aria-label={copy.products.sku}
          value={row.sku}
          onChange={(e) => patch({ sku: e.target.value })}
        />
      </TableCell>
      <TableCell>
        <Input
          size="sm"
          aria-label={copy.products.size}
          value={row.size}
          onChange={(e) => patch({ size: e.target.value })}
        />
      </TableCell>
      <TableCell>
        <Input
          size="sm"
          aria-label={copy.products.color}
          value={row.color ?? ""}
          onChange={(e) => patch({ color: e.target.value || null })}
        />
      </TableCell>
      <TableCell>
        <Input
          size="sm"
          mono
          inputMode="decimal"
          aria-label={copy.products.variantPrice}
          value={minorToBaht(row.priceMinor)}
          placeholder="inherit"
          onChange={(e) => patch({ priceMinor: parseBahtToMinor(e.target.value) })}
        />
      </TableCell>
      <TableCell>
        <Input
          size="sm"
          mono
          inputMode="numeric"
          aria-label={copy.products.quota}
          value={row.quota === null ? "" : String(row.quota)}
          placeholder="∞"
          onChange={(e) => patch({ quota: e.target.value === "" ? null : Number(e.target.value) })}
        />
      </TableCell>
      <TableCell numeric>{row.claimed}</TableCell>
      <TableCell>
        <Input
          size="sm"
          mono
          inputMode="numeric"
          aria-label={copy.products.stock}
          value={String(row.stock)}
          onChange={(e) => patch({ stock: Number(digitsOnly(e.target.value)) || 0 })}
        />
      </TableCell>
      <TableCell numeric>{row.reserved}</TableCell>
      <TableCell>
        <Checkbox
          aria-label={copy.common.active}
          checked={row.isActive}
          onCheckedChange={(checked) => patch({ isActive: checked })}
        />
      </TableCell>
      <TableCell>
        <div className="btn-row">
          <Button size="sm" disabled={!dirty} loading={saving} onClick={() => onSave(row)}>
            {copy.inventory.saveRow}
          </Button>
          <ConfirmButton
            variant="ghost"
            size="icon-sm"
            aria-label={`${copy.products.deleteVariant} ${row.sku}`}
            title={copy.products.deleteVariant}
            description={copy.common.confirmDeleteBody(row.sku)}
            confirmLabel={copy.common.delete}
            onConfirm={onDelete}
          >
            <Trash />
          </ConfirmButton>
        </div>
      </TableCell>
    </TableRow>
  )
}

// ── Images ──────────────────────────────────────────────────────────

function ImagesCard({ productId, images }: { productId: string; images: ImageRow[] }) {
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
  const patchRow = (id: string, changes: Partial<ImageRow>) =>
    setRows((current) => current.map((r) => (r.id === id ? { ...r, ...changes } : r)))

  const addFromLibrary = (media: MediaRow) =>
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

  return (
    <Card data-hook="image-manager">
      <CardHeader
        title={copy.products.images}
        description={copy.products.imagesHint}
        actions={
          <Button size="sm" variant="secondary" onClick={() => setPickerOpen(true)}>
            <Plus />
            {copy.products.addImage}
          </Button>
        }
      />
      <CardContent>
        {rows.length === 0 ? (
          <p className="muted">{copy.products.noImages}</p>
        ) : (
          <SortableList
            items={rows}
            onReorder={(ids) => {
              const byId = new Map(rows.map((row) => [row.id, row]))
              commit(ids.map((id) => byId.get(id)).filter((r): r is ImageRow => Boolean(r)))
            }}
            renderItem={(image) => (
              <div className="image-row">
                <img src={mediaUrl(image.r2Key)} alt="" width={48} height={60} />
                <Input
                  size="sm"
                  value={image.alt}
                  aria-label={copy.products.alt}
                  placeholder={copy.products.alt}
                  onChange={(e) => patchRow(image.id, { alt: e.target.value })}
                  onBlur={() => save.mutate(rows)}
                />
                <Input
                  size="sm"
                  value={image.variantColor ?? ""}
                  aria-label={copy.products.variantColor}
                  placeholder={copy.products.variantColor}
                  onChange={(e) => patchRow(image.id, { variantColor: e.target.value || null })}
                  onBlur={() => save.mutate(rows)}
                />
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`${copy.common.remove} ${image.alt}`}
                  onClick={() => commit(rows.filter((r) => r.id !== image.id))}
                >
                  <Trash />
                </Button>
              </div>
            )}
          />
        )}
      </CardContent>
      <MediaPicker open={pickerOpen} onOpenChange={setPickerOpen} onPick={addFromLibrary} />
    </Card>
  )
}

// ── Size chart builder ──────────────────────────────────────────────

function SizeChartCard({
  chart,
  onChange,
}: {
  chart: SizeChart | null
  onChange: (chart: SizeChart | null) => void
}) {
  const start = () =>
    onChange({ columns: ["Size", "Waist (cm)"], rows: [{ label: "M", values: [""] }], note: "" })

  if (!chart) {
    return (
      <Card data-hook="size-chart-builder">
        <CardHeader
          title={copy.products.sizeChart}
          description={copy.products.noSizeChart}
          actions={
            <Button size="sm" variant="secondary" onClick={start}>
              <Plus />
              {copy.common.add}
            </Button>
          }
        />
      </Card>
    )
  }

  const setColumn = (index: number, value: string) =>
    onChange({ ...chart, columns: chart.columns.map((c, i) => (i === index ? value : c)) })
  const setRowLabel = (rowIndex: number, label: string) =>
    onChange({ ...chart, rows: chart.rows.map((r, i) => (i === rowIndex ? { ...r, label } : r)) })
  const setCell = (rowIndex: number, valueIndex: number, value: string) =>
    onChange({
      ...chart,
      rows: chart.rows.map((r, i) =>
        i === rowIndex
          ? { ...r, values: r.values.map((v, j) => (j === valueIndex ? value : v)) }
          : r,
      ),
    })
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
    <Card data-hook="size-chart-builder">
      <CardHeader
        title={copy.products.sizeChart}
        description={copy.products.sizeChartHint}
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={addColumn}>
              {copy.products.addColumn}
            </Button>
            <Button size="sm" variant="secondary" onClick={addRow}>
              {copy.products.addRow}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
              {copy.common.remove}
            </Button>
          </>
        }
      />
      <CardContent>
        <TableContainer>
          <Table className="table--dense">
            <TableHeader>
              <TableRow>
                {chart.columns.map((column, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: columns are positional by design
                  <TableHead key={index}>
                    <Input
                      size="sm"
                      aria-label={`${copy.products.addColumn} ${index + 1}`}
                      value={column}
                      onChange={(e) => setColumn(index, e.target.value)}
                    />
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {chart.rows.map((row, rowIndex) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional by design
                <TableRow key={rowIndex}>
                  <TableCell>
                    <Input
                      size="sm"
                      aria-label={copy.products.size}
                      value={row.label}
                      onChange={(e) => setRowLabel(rowIndex, e.target.value)}
                    />
                  </TableCell>
                  {row.values.map((value, valueIndex) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: cells are positional by design
                    <TableCell key={valueIndex}>
                      <Input
                        size="sm"
                        mono
                        aria-label={chart.columns[valueIndex + 1] ?? ""}
                        value={value}
                        onChange={(e) => setCell(rowIndex, valueIndex, e.target.value)}
                      />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <Field label={copy.products.chartNote}>
          <Textarea
            rows={2}
            value={chart.note ?? ""}
            onChange={(e) => onChange({ ...chart, note: e.target.value })}
          />
        </Field>
      </CardContent>
    </Card>
  )
}
