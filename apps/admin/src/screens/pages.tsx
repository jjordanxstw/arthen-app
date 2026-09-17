import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ExternalLink, FileText, Plus, Save, Trash } from "lucide-react"
import { marked } from "marked"
import { useState } from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  ConfirmButton,
  DateTimePicker,
  EmptyState,
  Field,
  FormRow,
  Input,
  ListSkeleton,
  PageHeader,
  QueryView,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { useHotkey } from "@/hooks/use-hotkey"
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes"
import { api } from "@/lib/api"
import { fromLocalInput, toLocalInput } from "@/lib/format"
import { STOREFRONT_URL } from "@/lib/image"

interface PageRow {
  id: string
  slug: string
  title: string
  body: string
  isPublished: boolean
  publishAt: string | null
  seoTitle: string | null
  seoDescription: string | null
}

interface PageForm {
  slug: string
  title: string
  body: string
  isPublished: boolean
  publishAt: string
  seoTitle: string
  seoDescription: string
}

type EditorMode = "write" | "split" | "preview"

const toForm = (page: PageRow | null): PageForm => ({
  slug: page?.slug ?? "",
  title: page?.title ?? "",
  body: page?.body ?? "",
  isPublished: page?.isPublished ?? false,
  publishAt: toLocalInput(page?.publishAt ?? null),
  seoTitle: page?.seoTitle ?? "",
  seoDescription: page?.seoDescription ?? "",
})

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

  const newPageButton = (
    <Button onClick={() => setSelectedId("new")}>
      <Plus />
      {copy.pages.newPage}
    </Button>
  )

  return (
    <div className="screen" data-hook="pages">
      <PageHeader
        title={copy.pages.title}
        description={copy.pages.subtitle}
        actions={newPageButton}
      />

      <QueryView query={pages} skeleton={<ListSkeleton />}>
        {(data) => (
          <div className="master-detail">
            <Card flush>
              <CardContent>
                {data.items.length === 0 ? (
                  <p className="card__empty">{copy.common.emptyTable}</p>
                ) : (
                  <ul className="list-nav">
                    {data.items.map((page) => (
                      <li key={page.id}>
                        <button
                          type="button"
                          className="list-nav__item"
                          data-selected={page.id === selectedId || undefined}
                          onClick={() => setSelectedId(page.id)}
                        >
                          <span className="list-nav__title">{page.title}</span>
                          {page.isPublished &&
                          page.publishAt &&
                          new Date(page.publishAt) > new Date() ? (
                            <Badge tone="info">{copy.pages.scheduled}</Badge>
                          ) : (
                            <Badge tone={page.isPublished ? "success" : "neutral"}>
                              {page.isPublished ? copy.common.published : copy.common.draft}
                            </Badge>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {selectedId ? (
              <PageEditor
                key={selectedId}
                page={selected}
                onSaved={invalidate}
                onCreated={setSelectedId}
                onDelete={selected ? () => remove.mutate(selected.id) : undefined}
              />
            ) : (
              <EmptyState
                icon={<FileText />}
                title={copy.pages.empty}
                description={copy.pages.emptyHint}
                action={newPageButton}
              />
            )}
          </div>
        )}
      </QueryView>
    </div>
  )
}

function PageEditor({
  page,
  onSaved,
  onCreated,
  onDelete,
}: {
  page: PageRow | null
  onSaved: () => void
  /** A brand-new page was created: select it so the editor leaves "new" mode. */
  onCreated: (id: string) => void
  onDelete?: () => void
}) {
  // The form is the operator's working copy: only the baseline moves on save,
  // so a refetch never clobbers their edits.
  const [baseline, setBaseline] = useState<PageForm>(() => toForm(page))
  const [form, setForm] = useState<PageForm>(baseline)
  const [mode, setMode] = useState<EditorMode>("split")
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline)
  useUnsavedChanges(dirty)

  const set = <K extends keyof PageForm>(key: K, value: PageForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        slug: form.slug,
        title: form.title,
        body: form.body,
        isPublished: form.isPublished,
        publishAt: fromLocalInput(form.publishAt),
        seoTitle: form.seoTitle || null,
        seoDescription: form.seoDescription || null,
      }
      return page
        ? api.patch<PageRow>(`/v1/admin/pages/${page.id}`, payload)
        : api.post<PageRow>("/v1/admin/pages", payload)
    },
    onSuccess: (row) => {
      toast(copy.common.saved)
      setBaseline(form)
      onSaved()
      if (!page) onCreated(row.id)
    },
    onError: (error) => toast(error.message, "error"),
  })

  const canSave = Boolean(form.title.trim() && form.slug.trim()) && !save.isPending
  useHotkey("s", () => canSave && save.mutate(), { mod: true })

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
    <Card>
      <CardHeader
        title={page ? page.title : copy.pages.newPage}
        actions={
          <Switch
            label={copy.pages.publishToggle}
            checked={form.isPublished}
            onCheckedChange={(checked) => set("isPublished", checked)}
          />
        }
      />
      <CardContent>
        {form.isPublished ? (
          <Field label={copy.pages.publishAt} hint={copy.pages.publishAtHint}>
            <DateTimePicker value={form.publishAt} onChange={(value) => set("publishAt", value)} />
          </Field>
        ) : null}
        <FormRow>
          <Field label={copy.pages.pageTitle} required>
            <Input value={form.title} onChange={(e) => set("title", e.target.value)} />
          </Field>
          <Field label={copy.pages.slug} required>
            <Input mono value={form.slug} onChange={(e) => set("slug", e.target.value)} />
          </Field>
        </FormRow>

        <div className="split">
          <Tabs value={mode} onValueChange={(value) => setMode(value as EditorMode)}>
            <TabsList className="tabs__list--segmented" aria-label={copy.pages.body}>
              <TabsTrigger value="write">{copy.pages.write}</TabsTrigger>
              <TabsTrigger value="split">{copy.pages.split}</TabsTrigger>
              <TabsTrigger value="preview">{copy.pages.preview}</TabsTrigger>
            </TabsList>
          </Tabs>
          {page ? (
            <Button asChild variant="ghost" size="sm">
              <a href={`${STOREFRONT_URL}/pages/${page.slug}`} target="_blank" rel="noreferrer">
                <ExternalLink />
                {copy.pages.openOnSite}
              </a>
            </Button>
          ) : null}
        </div>

        <div className="markdown-split" data-mode={mode}>
          {mode !== "preview" ? (
            <Textarea
              mono
              className="markdown-input"
              rows={22}
              aria-label={copy.pages.body}
              value={form.body}
              onChange={(e) => set("body", e.target.value)}
            />
          ) : null}
          {mode !== "write" ? (
            <div
              className="markdown-preview prose"
              // biome-ignore lint/security/noDangerouslySetInnerHtml: marked over HTML-stripped input, same as storefront
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          ) : null}
        </div>
      </CardContent>
      <CardFooter>
        <div className="btn-row">
          {onDelete && page ? (
            <ConfirmButton
              variant="ghost"
              title={copy.common.confirmDeleteTitle}
              description={copy.common.confirmDeleteBody(page.title)}
              confirmLabel={copy.common.delete}
              onConfirm={onDelete}
            >
              <Trash />
              {copy.common.delete}
            </ConfirmButton>
          ) : null}
        </div>
        <Button disabled={!canSave} loading={save.isPending} onClick={() => save.mutate()}>
          <Save />
          {copy.common.save}
        </Button>
      </CardFooter>
    </Card>
  )
}
