import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Layers, Pencil, Plus, Trash, X } from "lucide-react"
import { useEffect, useState } from "react"
import {
  Badge,
  Button,
  Checkbox,
  ConfirmDialog,
  DataTable,
  Dialog,
  DialogContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  Field,
  Form,
  FormRow,
  FormSection,
  Input,
  PageHeader,
  QueryView,
  RowActions,
  SortableList,
  Switch,
  TableSkeleton,
  Textarea,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { type AdminProductRow, productsQuery } from "@/queries"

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

function makeColumns(
  onEdit: (row: CollectionRow) => void,
  onDelete: (row: CollectionRow) => void,
): ColumnDef<CollectionRow, unknown>[] {
  return [
    {
      id: "name",
      header: copy.collections.name,
      accessorFn: (row) => row.collection.name,
      cell: ({ row }) => <strong>{row.original.collection.name}</strong>,
    },
    {
      id: "slug",
      header: copy.collections.slug,
      accessorFn: (row) => row.collection.slug,
      cell: ({ row }) => <span className="mono">/{row.original.collection.slug}</span>,
    },
    {
      id: "products",
      header: copy.collections.products,
      accessorFn: (row) => row.productIds.length,
      cell: ({ row }) => copy.collections.productsCount(row.original.productIds.length),
      meta: { numeric: true },
    },
    {
      id: "status",
      header: copy.products.statusHeader,
      accessorFn: (row) => row.collection.isActive,
      cell: ({ row }) => (
        <Badge tone={row.original.collection.isActive ? "success" : "neutral"} dot>
          {row.original.collection.isActive ? copy.common.active : copy.common.inactive}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: () => <span className="sr-only">{copy.common.actions}</span>,
      enableSorting: false,
      meta: { className: "shrink" },
      cell: ({ row }) => (
        <RowActions label={`${copy.common.moreActions}: ${row.original.collection.name}`}>
          <DropdownMenuItem icon={<Pencil />} onSelect={() => onEdit(row.original)}>
            {copy.common.edit}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem tone="danger" icon={<Trash />} onSelect={() => onDelete(row.original)}>
            {copy.common.delete}
          </DropdownMenuItem>
        </RowActions>
      ),
    },
  ]
}

export function CollectionsScreen() {
  const queryClient = useQueryClient()
  const collections = useQuery({
    queryKey: ["admin-collections"],
    queryFn: () => api.get<{ items: CollectionRow[] }>("/v1/admin/collections"),
  })
  const products = useQuery(productsQuery)
  const [editing, setEditing] = useState<CollectionRow | "new" | null>(null)
  const [deleting, setDeleting] = useState<CollectionRow | null>(null)

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin-collections"] })
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/v1/admin/collections/${id}`),
    onSuccess: invalidate,
    onError: (error) => toast(error.message, "error"),
  })

  const columns = makeColumns(setEditing, setDeleting)
  const newCollectionButton = (
    <Button onClick={() => setEditing("new")}>
      <Plus />
      {copy.collections.newCollection}
    </Button>
  )

  return (
    <div className="screen" data-hook="collections">
      <PageHeader
        title={copy.collections.title}
        description={copy.collections.subtitle}
        actions={newCollectionButton}
      />

      <QueryView query={collections} skeleton={<TableSkeleton rows={5} columns={5} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState
              icon={<Layers />}
              title={copy.collections.empty}
              description={copy.collections.emptyHint}
              action={newCollectionButton}
            />
          ) : (
            <DataTable
              columns={columns}
              data={data.items}
              getRowId={(row) => row.collection.id}
              onRowClick={(row) => setEditing(row)}
              sortable
            />
          )
        }
      </QueryView>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title={copy.common.confirmDeleteTitle}
        description={deleting ? copy.common.confirmDeleteBody(deleting.collection.name) : ""}
        confirmLabel={copy.common.delete}
        onConfirm={() => (deleting ? remove.mutateAsync(deleting.collection.id) : null)}
      />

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
  const canSave = form.name.trim().length > 0 && form.slug.trim().length > 0
  const submit = () => {
    if (canSave && !save.isPending) save.mutate()
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        size="lg"
        title={row ? copy.collections.editCollection : copy.collections.newCollection}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              {copy.common.cancel}
            </Button>
            <Button disabled={!canSave} loading={save.isPending} onClick={submit}>
              {copy.common.save}
            </Button>
          </>
        }
      >
        <Form onSubmit={submit}>
          <FormRow>
            <Field label={copy.collections.name} required>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label={copy.collections.slug} required>
              <Input
                mono
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
              />
            </Field>
          </FormRow>
          <Field label={copy.collections.description}>
            <Textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <FormRow>
            <Field label={copy.collections.hero}>
              <Input
                mono
                value={form.heroKey}
                onChange={(e) => setForm({ ...form, heroKey: e.target.value })}
              />
            </Field>
            <Field label={copy.collections.releasedAt}>
              <Input
                type="date"
                value={form.releasedAt}
                onChange={(e) => setForm({ ...form, releasedAt: e.target.value })}
              />
            </Field>
          </FormRow>
          <Switch
            label={copy.common.active}
            checked={form.isActive}
            onCheckedChange={(checked) => setForm({ ...form, isActive: checked })}
          />

          <div className="assign">
            <FormSection
              title={copy.collections.selected}
              description={copy.collections.assignHint}
            >
              {selected.length === 0 ? (
                <p className="muted">{copy.collections.noneSelected}</p>
              ) : (
                <SortableList
                  items={selected.map((id) => ({ id }))}
                  onReorder={setSelected}
                  renderItem={({ id }) => {
                    const name = productById.get(id)?.name ?? id
                    return (
                      <div className="row">
                        <div className="row__main">
                          <span className="row__title">{name}</span>
                        </div>
                        <div className="row__side">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`${copy.common.remove} ${name}`}
                            onClick={() => setSelected(selected.filter((s) => s !== id))}
                          >
                            <X />
                          </Button>
                        </div>
                      </div>
                    )
                  }}
                />
              )}
            </FormSection>
            <FormSection title={copy.collections.available}>
              {unselected.length === 0 ? (
                <p className="muted">{copy.collections.noneAvailable}</p>
              ) : (
                <div className="assign__list">
                  {unselected.map((p) => (
                    <Checkbox
                      key={p.product.id}
                      label={p.product.name}
                      checked={false}
                      onCheckedChange={() => setSelected([...selected, p.product.id])}
                    />
                  ))}
                </div>
              )}
            </FormSection>
          </div>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
