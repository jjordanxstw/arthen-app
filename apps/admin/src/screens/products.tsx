import { Badge, Button, Skeleton, toast } from "@arthen/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { ConfirmButton, LoadError, ScreenHeader, SortableList } from "@/components/shared"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { priceMinor } from "@/lib/format"
import { mediaUrl } from "@/lib/image"

export interface AdminProductRow {
  product: {
    id: string
    slug: string
    name: string
    status: "draft" | "active" | "archived"
    sellingMode: "preorder" | "stocked"
    priceMinor: number
    currency: string
    isFeatured: boolean
  }
  variants: { id: string; size: string; claimed: number; quota: number | null; stock: number }[]
  images: { r2Key: string; alt: string }[]
}

export function ProductsScreen() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const products = useQuery({
    queryKey: ["admin-products"],
    queryFn: () => api.get<{ items: AdminProductRow[] }>("/v1/admin/products"),
  })

  const reorder = useMutation({
    mutationFn: (ids: string[]) => api.post("/v1/admin/products/reorder", { ids }),
    // Optimistic: reorder locally, roll back on failure (spec §12.2).
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: ["admin-products"] })
      const previous = queryClient.getQueryData<{ items: AdminProductRow[] }>(["admin-products"])
      if (previous) {
        const byId = new Map(previous.items.map((row) => [row.product.id, row]))
        queryClient.setQueryData(["admin-products"], {
          items: ids.map((id) => byId.get(id)).filter((r): r is AdminProductRow => Boolean(r)),
        })
      }
      return { previous }
    },
    onError: (error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(["admin-products"], context.previous)
      toast(error.message, "error")
    },
    onSuccess: () => toast(copy.common.saved),
  })

  const duplicate = useMutation({
    mutationFn: (id: string) => api.post<{ id: string }>(`/v1/admin/products/${id}/duplicate`),
    onSuccess: (row) => {
      queryClient.invalidateQueries({ queryKey: ["admin-products"] })
      navigate({ to: "/products/$productId", params: { productId: row.id } })
    },
    onError: (error) => toast(error.message, "error"),
  })

  const setStatus = useMutation({
    mutationFn: (input: { id: string; status: string }) =>
      api.post(`/v1/admin/products/${input.id}/status`, { status: input.status }),
    onSuccess: () => {
      toast(copy.common.saved)
      queryClient.invalidateQueries({ queryKey: ["admin-products"] })
    },
    onError: (error) => toast(error.message, "error"),
  })

  return (
    <div className="adm-screen" data-hook="products">
      <ScreenHeader title={copy.products.title}>
        <Link
          to="/products/$productId"
          params={{ productId: "new" }}
          className="ui-button ui-button--primary ui-button--sm"
        >
          {copy.products.newProduct}
        </Link>
      </ScreenHeader>

      {products.isPending ? (
        <Skeleton height="16rem" />
      ) : products.isError ? (
        <LoadError retry={() => products.refetch()} />
      ) : products.data.items.length === 0 ? (
        <p className="adm-muted">{copy.common.emptyTable}</p>
      ) : (
        <SortableList
          items={products.data.items.map((row) => ({ ...row, id: row.product.id }))}
          onReorder={(ids) => reorder.mutate(ids)}
          renderItem={(row) => (
            <div className="adm-product-row">
              {row.images[0] ? (
                <img
                  src={mediaUrl(row.images[0].r2Key)}
                  alt=""
                  className="adm-product-thumb"
                  width={48}
                  height={60}
                />
              ) : (
                <span className="adm-product-thumb adm-product-thumb--empty" />
              )}
              <div className="adm-product-info">
                <Link
                  to="/products/$productId"
                  params={{ productId: row.product.id }}
                  className="adm-product-name"
                >
                  {row.product.name}
                </Link>
                <p className="adm-muted">
                  {priceMinor(row.product.priceMinor, row.product.currency)} ·{" "}
                  {row.product.sellingMode === "preorder"
                    ? copy.products.preorder
                    : copy.products.stocked}{" "}
                  · {row.variants.length} {copy.products.variants.toLowerCase().slice(0, 8)}
                </p>
              </div>
              <Badge
                tone={
                  row.product.status === "active"
                    ? "success"
                    : row.product.status === "archived"
                      ? "danger"
                      : "neutral"
                }
              >
                {row.product.status}
              </Badge>
              <div className="adm-btn-row">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setStatus.mutate({
                      id: row.product.id,
                      status: row.product.status === "active" ? "draft" : "active",
                    })
                  }
                >
                  {row.product.status === "active"
                    ? copy.products.unpublish
                    : copy.products.publish}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => duplicate.mutate(row.product.id)}>
                  {copy.products.duplicate}
                </Button>
                <ConfirmButton
                  label={copy.products.archive}
                  title={copy.products.archive}
                  body={copy.common
                    .confirmDeleteBody(row.product.name)
                    .replace("deleted", "archived")}
                  variant="ghost"
                  onConfirm={() =>
                    setStatus.mutateAsync({ id: row.product.id, status: "archived" })
                  }
                />
              </div>
            </div>
          )}
        />
      )}
    </div>
  )
}
