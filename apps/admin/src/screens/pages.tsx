import {
  Badge,
  Button,
  Checkbox,
  Field,
  IconExternal,
  Input,
  Skeleton,
  Textarea,
  toast,
} from "@arthen/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { marked } from "marked"
import { useEffect, useState } from "react"
import { ConfirmButton, LoadError, ScreenHeader } from "@/components/shared"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { STOREFRONT_URL } from "@/lib/image"

interface PageRow {
  id: string
  slug: string
  title: string
  body: string
  isPublished: boolean
  seoTitle: string | null
  seoDescription: string | null
}

export function PagesScreen() {
  const queryClient = useQueryClient()
  const pages = useQuery({
    queryKey: ["admin-pages"],
    queryFn: () => api.get<{ items: PageRow[] }>("/v1/admin/pages"),
  })
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null)
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin-pages"] })

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/v1/admin/pages/${id}`),
    onSuccess: () => {
      invalidate()
      setSelectedId(null)
    },
    onError: (error) => toast(error.message, "error"),
  })

  const selected =
    selectedId === "new" ? null : (pages.data?.items.find((p) => p.id === selectedId) ?? null)

  return (
    <div className="adm-screen" data-hook="pages">
      <ScreenHeader title={copy.pages.title}>
        <Button size="sm" onClick={() => setSelectedId("new")}>
          {copy.pages.newPage}
        </Button>
      </ScreenHeader>

      {pages.isPending ? (
        <Skeleton height="12rem" />
      ) : pages.isError ? (
        <LoadError retry={() => pages.refetch()} />
      ) : (
        <div className="adm-pages-layout">
          <ul className="adm-page-list">
            {pages.data.items.map((page) => (
              <li key={page.id}>
                <button
                  type="button"
                  className="adm-page-list-item"
                  data-selected={page.id === selectedId || undefined}
                  onClick={() => setSelectedId(page.id)}
                >
                  <span>{page.title}</span>
                  <Badge tone={page.isPublished ? "success" : "neutral"}>
                    {page.isPublished ? copy.common.published : copy.common.draft}
                  </Badge>
                </button>
              </li>
            ))}
          </ul>

          {selectedId ? (
            <PageEditor
              key={selectedId}
              page={selected}
              onSaved={invalidate}
              onDelete={selected ? () => remove.mutate(selected.id) : undefined}
            />
          ) : (
            <p className="adm-muted">{copy.common.emptyTable}</p>
          )}
        </div>
      )}
    </div>
  )
}

function PageEditor({
  page,
  onSaved,
  onDelete,
}: {
  page: PageRow | null
  onSaved: () => void
  onDelete?: () => void
}) {
  const [form, setForm] = useState({
    slug: page?.slug ?? "",
    title: page?.title ?? "",
    body: page?.body ?? "",
    isPublished: page?.isPublished ?? false,
    seoTitle: page?.seoTitle ?? "",
    seoDescription: page?.seoDescription ?? "",
  })
  const [showPreview, setShowPreview] = useState(true)
  useEffect(() => {
    setForm({
      slug: page?.slug ?? "",
      title: page?.title ?? "",
      body: page?.body ?? "",
      isPublished: page?.isPublished ?? false,
      seoTitle: page?.seoTitle ?? "",
      seoDescription: page?.seoDescription ?? "",
    })
  }, [page])

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        slug: form.slug,
        title: form.title,
        body: form.body,
        isPublished: form.isPublished,
        seoTitle: form.seoTitle || null,
        seoDescription: form.seoDescription || null,
      }
      return page
        ? api.patch(`/v1/admin/pages/${page.id}`, payload)
        : api.post("/v1/admin/pages", payload)
    },
    onSuccess: () => {
      toast(copy.common.saved)
      onSaved()
    },
    onError: (error) => toast(error.message, "error"),
  })

  // Same hardening as the storefront renderer: raw HTML stripped before
  // parsing, link schemes validated after.
  const previewHtml = marked
    .parse(form.body.replace(/<[^>]*>/g, ""), { async: false, gfm: true })
    .replace(/(href|src)="([^"]*)"/gi, (match, attr: string, value: string) => {
      const v = value.trim().toLowerCase()
      const allowed =
        v.startsWith("http://") ||
        v.startsWith("https://") ||
        v.startsWith("mailto:") ||
        v.startsWith("tel:") ||
        v.startsWith("/") ||
        v.startsWith("#")
      return allowed ? match : `${attr}="#"`
    })

  return (
    <div className="adm-page-editor">
      <div className="adm-form-row">
        <Field label={copy.pages.pageTitle} required>
          {(props) => (
            <Input
              {...props}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          )}
        </Field>
        <Field label={copy.pages.slug} required>
          {(props) => (
            <Input
              {...props}
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
            />
          )}
        </Field>
      </div>

      <div className="adm-editor-toolbar">
        <Checkbox
          label={copy.pages.publishToggle}
          checked={form.isPublished}
          onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
        />
        <Checkbox
          label={copy.pages.preview}
          checked={showPreview}
          onChange={(e) => setShowPreview(e.target.checked)}
        />
        {page ? (
          <a
            href={`${STOREFRONT_URL}/pages/${page.slug}`}
            target="_blank"
            rel="noreferrer"
            className="adm-text-link"
          >
            <IconExternal size={13} /> {copy.pages.openOnSite}
          </a>
        ) : null}
      </div>

      <div className="adm-markdown-split" data-preview={showPreview || undefined}>
        <Textarea
          aria-label={copy.pages.body}
          value={form.body}
          rows={22}
          onChange={(e) => setForm({ ...form, body: e.target.value })}
          className="adm-markdown-input"
        />
        {showPreview ? (
          <div
            className="adm-markdown-preview adm-prose"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: marked over HTML-stripped input, same as storefront
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
        ) : null}
      </div>

      <div className="adm-btn-row">
        <Button loading={save.isPending} onClick={() => save.mutate()}>
          {copy.common.save}
        </Button>
        {onDelete && page ? (
          <ConfirmButton
            label={copy.common.delete}
            title={copy.common.confirmDeleteTitle}
            body={copy.common.confirmDeleteBody(page.title)}
            onConfirm={onDelete}
          />
        ) : null}
      </div>
    </div>
  )
}
