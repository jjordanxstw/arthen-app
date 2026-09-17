import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { Archive, Copy, ImageOff, Package, Pencil, Plus } from "lucide-react"
import { useState } from "react"
import {
  Badge,
  type BadgeTone,
  Button,
  ConfirmDialog,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  ListSkeleton,
  PageHeader,
  QueryView,
  RowActions,
  SortableList,
  Switch,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { priceMinor } from "@/lib/format"
import { mediaUrl } from "@/lib/image"
import { type AdminProductRow, productsQuery } from "@/queries"

const STATUS_TONE: Record<AdminProductRow["product"]["status"], BadgeTone> = {
  draft: "neutral",
  active: "success",
  archived: "danger",
}

export function ProductsScreen() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const products = useQuery(productsQuery)
  const [archiving, setArchiving] = useState<AdminProductRow | null>(null)

  const reorder = useMutation({
    mutationFn: (ids: string[]) => api.post("/v1/admin/products/reorder", { ids }),
    // Optimistic: reorder locally, roll back on failure (spec §12.2).
    onMutate: async (ids) => {
      await queryClient.cancelQueries(productsQuery)
      const previous = queryClient.getQueryData(productsQuery.queryKey)
      if (previous) {
        const byId = new Map(previous.items.map((row) => [row.product.id, row]))
        queryClient.setQueryData(productsQuery.queryKey, {
          items: ids.map((id) => byId.get(id)).filter((r): r is AdminProductRow => Boolean(r)),
        })
      }
      return { previous }
    },
    onError: (error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(productsQuery.queryKey, context.previous)
      toast(error.message, "error")
    },
    onSuccess: () => toast(copy.common.saved),
  })

  const duplicate = useMutation({
    mutationFn: (id: string) => api.post<{ id: string }>(`/v1/admin/products/${id}/duplicate`),
    onSuccess: (row) => {
      queryClient.invalidateQueries(productsQuery)
      navigate({ to: "/products/$productId", params: { productId: row.id } })
    },
    onError: (error) => toast(error.message, "error"),
  })

  const setStatus = useMutation({
    mutationFn: (input: {
      id: string
      status: AdminProductRow["product"]["status"]
      /** The caller shows its own toast (archive offers an undo). */
      silent?: boolean
    }) => api.post(`/v1/admin/products/${input.id}/status`, { status: input.status }),
    onSuccess: (_result, input) => {
      if (!input.silent) toast(copy.common.saved)
      queryClient.invalidateQueries(productsQuery)
    },
    onError: (error) => toast(error.message, "error"),
  })

  const newProductButton = (
    <Button asChild>
      <Link to="/products/$productId" params={{ productId: "new" }}>
        <Plus />
        {copy.products.newProduct}
      </Link>
    </Button>
  )

  return (
    <div className="screen" data-hook="products">
      <PageHeader
        title={copy.products.title}
        description={copy.products.subtitle}
        actions={newProductButton}
      />

      <QueryView query={products} skeleton={<ListSkeleton />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState
              icon={<Package />}
              title={copy.products.empty}
              description={copy.products.emptyHint}
              action={newProductButton}
            />
          ) : (
            <SortableList
              items={data.items.map((row) => ({ ...row, id: row.product.id }))}
              onReorder={(ids) => reorder.mutate(ids)}
              renderItem={(row) => (
                <ProductRow
                  row={row}
                  onEdit={() =>
                    navigate({ to: "/products/$productId", params: { productId: row.product.id } })
                  }
                  onPublishedChange={(published) =>
                    setStatus.mutate({ id: row.product.id, status: published ? "active" : "draft" })
                  }
                  onDuplicate={() => duplicate.mutate(row.product.id)}
                  onArchive={() => setArchiving(row)}
                />
              )}
            />
          )
        }
      </QueryView>

      <ConfirmDialog
        open={archiving !== null}
        onOpenChange={(open) => {
          if (!open) setArchiving(null)
        }}
        title={copy.products.archive}
        description={archiving ? copy.products.archiveBody(archiving.product.name) : ""}
        confirmLabel={copy.products.archive}
        onConfirm={async () => {
          if (!archiving) return
          const { id, name, status: before } = archiving.product
          await setStatus.mutateAsync({ id, status: "archived", silent: true })
          toast(copy.products.archived(name), "info", undefined, {
            label: copy.common.undo,
            onClick: () => setStatus.mutate({ id, status: before }),
          })
        }}
      />
    </div>
  )
}

function ProductRow({
  row,
  onEdit,
  onPublishedChange,
  onDuplicate,
  onArchive,
}: {
  row: AdminProductRow
  onEdit: () => void
  onPublishedChange: (published: boolean) => void
  onDuplicate: () => void
  onArchive: () => void
}) {
  const { product, variants, images } = row
  const cover = images[0]
  const claimed = variants.reduce((sum, variant) => sum + variant.claimed, 0)
  return (
    <div className="row">
      {cover ? (
        <img src={mediaUrl(cover.r2Key)} alt="" className="row__thumb" width={48} height={60} />
      ) : (
        <span className="row__thumb row__thumb--empty" aria-hidden="true">
          <ImageOff />
        </span>
      )}
      <div className="row__main">
        <Link to="/products/$productId" params={{ productId: product.id }} className="row__title">
          {product.name}
        </Link>
        <p className="row__meta">
          <span className="num">{priceMinor(product.priceMinor, product.currency)}</span> ·{" "}
          {copy.products.mode[product.sellingMode]} ·{" "}
          {copy.common.count(variants.length, "variant", "variants")}
          {claimed > 0 ? ` · ${claimed} ${copy.products.claimed.toLowerCase()}` : ""}
        </p>
      </div>
      <div className="row__side">
        {product.status === "active" &&
        product.publishAt &&
        new Date(product.publishAt) > new Date() ? (
          <Badge tone="info" dot>
            {copy.products.scheduled}
          </Badge>
        ) : (
          <Badge tone={STATUS_TONE[product.status]} dot>
            {copy.products.statusBadge[product.status]}
          </Badge>
        )}
        <Switch
          size="sm"
          checked={product.status === "active"}
          disabled={product.status === "archived"}
          onCheckedChange={onPublishedChange}
          aria-label={product.status === "active" ? copy.products.unpublish : copy.products.publish}
        />
        <RowActions label={`${copy.common.moreActions}: ${product.name}`}>
          <DropdownMenuItem icon={<Pencil />} onSelect={onEdit}>
            {copy.common.edit}
          </DropdownMenuItem>
          <DropdownMenuItem icon={<Copy />} onSelect={onDuplicate}>
            {copy.products.duplicate}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            icon={<Archive />}
            tone="danger"
            disabled={product.status === "archived"}
            onSelect={onArchive}
          >
            {copy.products.archive}
          </DropdownMenuItem>
        </RowActions>
      </div>
    </div>
  )
}
