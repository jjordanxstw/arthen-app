import { Button, Checkbox, Dialog, Field, Input, Skeleton, Textarea, toast } from "@arthen/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { ConfirmButton, LoadError, ScreenHeader, SortableList } from "@/components/shared"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import type { AdminProductRow } from "./products"

interface CollectionRow {
  collection: {
    id: string
    slug: string
    name: string
    description: string | null
    heroR2Key: string | null
    releasedAt: string | null
    isActive: boolean
    sortOrder: number
    seoTitle: string | null
    seoDescription: string | null
  }
  productIds: string[]
}

export function CollectionsScreen() {
  const queryClient = useQueryClient()
  const collections = useQuery({
    queryKey: ["admin-collections"],
    queryFn: () => api.get<{ items: CollectionRow[] }>("/v1/admin/collections"),
  })
  const products = useQuery({
    queryKey: ["admin-products"],
    queryFn: () => api.get<{ items: AdminProductRow[] }>("/v1/admin/products"),
  })
  const [editing, setEditing] = useState<CollectionRow | "new" | null>(null)

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin-collections"] })
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/v1/admin/collections/${id}`),
    onSuccess: invalidate,
    onError: (error) => toast(error.message, "error"),
  })

  return (
    <div className="adm-screen" data-hook="collections">
      <ScreenHeader title={copy.collections.title}>
        <Button size="sm" onClick={() => setEditing("new")}>
          {copy.collections.newCollection}
        </Button>
      </ScreenHeader>

      {collections.isPending ? (
        <Skeleton height="12rem" />
      ) : collections.isError ? (
        <LoadError retry={() => collections.refetch()} />
      ) : collections.data.items.length === 0 ? (
        <p className="adm-muted">{copy.common.emptyTable}</p>
      ) : (
        <ul className="adm-cards">
          {collections.data.items.map((row) => (
            <li key={row.collection.id} className="adm-card">
              <div>
                <p className="adm-card-title">{row.collection.name}</p>
                <p className="adm-muted">
                  /{row.collection.slug} · {row.productIds.length} products ·{" "}
                  {row.collection.isActive ? copy.common.active : copy.common.inactive}
                </p>
              </div>
              <div className="adm-btn-row">
                <Button size="sm" variant="secondary" onClick={() => setEditing(row)}>
                  {copy.common.edit}
                </Button>
                <ConfirmButton
                  label={copy.common.delete}
                  title={copy.common.confirmDeleteTitle}
                  body={copy.common.confirmDeleteBody(row.collection.name)}
                  onConfirm={() => remove.mutateAsync(row.collection.id)}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing ? (
        <CollectionDialog
          row={editing === "new" ? null : editing}
          products={products.data?.items ?? []}
          onClose={() => setEditing(null)}
          onSaved={invalidate}
        />
      ) : null}
    </div>
  )
}

function CollectionDialog({
  row,
  products,
  onClose,
  onSaved,
}: {
  row: CollectionRow | null
  products: AdminProductRow[]
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState({
    slug: row?.collection.slug ?? "",
    name: row?.collection.name ?? "",
    description: row?.collection.description ?? "",
    heroKey: row?.collection.heroR2Key ?? "",
    releasedAt: row?.collection.releasedAt ?? "",
    isActive: row?.collection.isActive ?? true,
    seoTitle: row?.collection.seoTitle ?? "",
    seoDescription: row?.collection.seoDescription ?? "",
  })
  const [selected, setSelected] = useState<string[]>(row?.productIds ?? [])
  useEffect(() => setSelected(row?.productIds ?? []), [row])

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        slug: form.slug,
        name: form.name,
        description: form.description || null,
        heroKey: form.heroKey || null,
        releasedAt: form.releasedAt || null,
        isActive: form.isActive,
        sortOrder: row?.collection.sortOrder ?? 0,
        seoTitle: form.seoTitle || null,
        seoDescription: form.seoDescription || null,
      }
      const saved = row
        ? await api.patch<{ id: string }>(`/v1/admin/collections/${row.collection.id}`, payload)
        : await api.post<{ id: string }>("/v1/admin/collections", payload)
      await api.put(`/v1/admin/collections/${saved.id}/products`, { productIds: selected })
    },
    onSuccess: () => {
      toast(copy.common.saved)
      onSaved()
      onClose()
    },
    onError: (error) => toast(error.message, "error"),
  })

  const productById = new Map(products.map((p) => [p.product.id, p.product]))
  const unselected = products.filter((p) => !selected.includes(p.product.id))

  return (
    <Dialog
      open
      onClose={onClose}
      title={row ? copy.common.edit : copy.collections.newCollection}
      className="adm-wide-dialog"
    >
      <div className="adm-form">
        <div className="adm-form-row">
          <Field label={copy.collections.name} required>
            {(props) => (
              <Input
                {...props}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            )}
          </Field>
          <Field label={copy.collections.slug} required>
            {(props) => (
              <Input
                {...props}
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
              />
            )}
          </Field>
        </div>
        <Field label={copy.collections.description}>
          {(props) => (
            <Textarea
              {...props}
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          )}
        </Field>
        <div className="adm-form-row">
          <Field label={copy.collections.hero}>
            {(props) => (
              <Input
                {...props}
                value={form.heroKey}
                onChange={(e) => setForm({ ...form, heroKey: e.target.value })}
              />
            )}
          </Field>
          <Field label={copy.collections.releasedAt}>
            {(props) => (
              <Input
                {...props}
                type="date"
                value={form.releasedAt}
                onChange={(e) => setForm({ ...form, releasedAt: e.target.value })}
              />
            )}
          </Field>
          <Checkbox
            label={copy.common.active}
            checked={form.isActive}
            onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
          />
        </div>

        <fieldset className="adm-fieldset">
          <legend>{copy.collections.products}</legend>
          <p className="adm-muted">{copy.collections.assignHint}</p>
          <SortableList
            items={selected.map((id) => ({ id }))}
            onReorder={setSelected}
            renderItem={({ id }) => (
              <div className="adm-assign-row">
                <span>{productById.get(id)?.name ?? id}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelected(selected.filter((s) => s !== id))}
                >
                  {copy.common.remove}
                </Button>
              </div>
            )}
          />
          {unselected.map((p) => (
            <Checkbox
              key={p.product.id}
              label={p.product.name}
              checked={false}
              onChange={() => setSelected([...selected, p.product.id])}
            />
          ))}
        </fieldset>

        <div className="adm-btn-row">
          <Button loading={save.isPending} onClick={() => save.mutate()}>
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
