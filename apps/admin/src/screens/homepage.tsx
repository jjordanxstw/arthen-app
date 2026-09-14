import {
  FEATURE_ICONS,
  HOME_SECTION_TYPES,
  type HomeSectionType,
  homeSectionContentSchemas,
} from "@arthen/contracts"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronDown, ExternalLink, House, Pencil, Plus, Trash, X } from "lucide-react"
import { type ChangeEvent, useState } from "react"
import {
  Button,
  Checkbox,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  Field,
  Form,
  FormError,
  FormRow,
  FormSection,
  Input,
  ListSkeleton,
  PageHeader,
  QueryView,
  RowActions,
  Select,
  type SelectOption,
  SortableList,
  Switch,
  Textarea,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { STOREFRONT_URL } from "@/lib/image"

interface SectionRow {
  id: string
  type: HomeSectionType
  position: number
  isActive: boolean
  content: Record<string, unknown>
}

interface FeatureItem {
  icon: string
  label: string
  description?: string
}

// Contract-driven so a new type can never be silently missing from the picker.
const TYPES: readonly HomeSectionType[] = HOME_SECTION_TYPES

const typeLabel = (type: HomeSectionType) => copy.homepage.sectionTypes[type] ?? type

const GATE_EFFECT_OPTIONS: SelectOption[] = [
  { value: "bloom", label: copy.homepage.fields.gateEffectBloom },
  { value: "none", label: copy.homepage.fields.gateEffectNone },
]
const GATE_DENSITY_OPTIONS: SelectOption[] = Object.entries(
  copy.homepage.fields.gateDensityLevels,
).map(([value, label]) => ({ value, label }))
const FEATURE_ICON_OPTIONS: SelectOption[] = FEATURE_ICONS.map((icon) => ({
  value: icon,
  label: icon,
}))
const DEFAULT_NAV_ITEMS = ["shop", "lookbook", "archive", "about", "contact"]

export function HomepageScreen() {
  const queryClient = useQueryClient()
  const sections = useQuery({
    queryKey: ["home-sections"],
    queryFn: () => api.get<{ items: SectionRow[] }>("/v1/admin/home-sections"),
  })
  const [editing, setEditing] = useState<SectionRow | null>(null)
  const [deleting, setDeleting] = useState<SectionRow | null>(null)

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["home-sections"] })

  const reorder = useMutation({
    mutationFn: (ids: string[]) => api.post("/v1/admin/home-sections/reorder", { ids }),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: ["home-sections"] })
      const previous = queryClient.getQueryData<{ items: SectionRow[] }>(["home-sections"])
      if (previous) {
        const byId = new Map(previous.items.map((s) => [s.id, s]))
        queryClient.setQueryData(["home-sections"], {
          items: ids.map((id) => byId.get(id)).filter((s): s is SectionRow => Boolean(s)),
        })
      }
      return { previous }
    },
    onError: (error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(["home-sections"], context.previous)
      toast(error.message, "error")
    },
    onSuccess: () => toast(copy.common.saved),
  })

  const toggle = useMutation({
    mutationFn: (section: SectionRow) =>
      api.patch(`/v1/admin/home-sections/${section.id}`, {
        type: section.type,
        content: section.content,
        isActive: !section.isActive,
      }),
    onSuccess: () => {
      toast(copy.common.saved)
      invalidate()
    },
    onError: (error) => toast(error.message, "error"),
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/v1/admin/home-sections/${id}`),
    onSuccess: invalidate,
    onError: (error) => toast(error.message, "error"),
  })

  const add = useMutation({
    mutationFn: (type: HomeSectionType) =>
      api.post<SectionRow>("/v1/admin/home-sections", {
        type,
        content: defaultContent(type),
        isActive: false,
      }),
    onSuccess: (section) => {
      invalidate()
      setEditing(section)
    },
    onError: (error) => toast(error.message, "error"),
  })

  const addMenu = <AddSectionMenu loading={add.isPending} onAdd={(type) => add.mutate(type)} />

  return (
    <div className="screen" data-hook="homepage-builder">
      <PageHeader
        title={copy.homepage.title}
        description={copy.homepage.subtitle}
        actions={
          <>
            <Button asChild variant="secondary">
              <a href={STOREFRONT_URL} target="_blank" rel="noreferrer">
                <ExternalLink />
                {copy.homepage.preview}
              </a>
            </Button>
            {addMenu}
          </>
        }
      />

      <QueryView query={sections} skeleton={<ListSkeleton />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState
              icon={<House />}
              title={copy.homepage.empty}
              description={copy.homepage.emptyHint}
              action={addMenu}
            />
          ) : (
            <SortableList
              items={data.items}
              onReorder={(ids) => reorder.mutate(ids)}
              renderItem={(section) => (
                <div className="row">
                  <div className="row__main">
                    <span className="row__title">{typeLabel(section.type)}</span>
                    <p className="row__meta">{summarize(section)}</p>
                  </div>
                  <div className="row__side">
                    <Switch
                      size="sm"
                      checked={section.isActive}
                      onCheckedChange={() => toggle.mutate(section)}
                      aria-label={`${copy.homepage.showOnSite}: ${typeLabel(section.type)}`}
                    />
                    <RowActions label={`${copy.common.moreActions}: ${typeLabel(section.type)}`}>
                      <DropdownMenuItem icon={<Pencil />} onSelect={() => setEditing(section)}>
                        {copy.common.edit}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        tone="danger"
                        icon={<Trash />}
                        onSelect={() => setDeleting(section)}
                      >
                        {copy.common.delete}
                      </DropdownMenuItem>
                    </RowActions>
                  </div>
                </div>
              )}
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
        description={deleting ? copy.common.confirmDeleteBody(typeLabel(deleting.type)) : ""}
        confirmLabel={copy.common.delete}
        onConfirm={() => (deleting ? remove.mutateAsync(deleting.id) : null)}
      />

      {editing ? (
        <SectionDialog
          section={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            invalidate()
            setEditing(null)
          }}
        />
      ) : null}
    </div>
  )
}

/** "Add section" picker: one entry per contract section type. */
function AddSectionMenu({
  loading,
  onAdd,
}: {
  loading: boolean
  onAdd: (type: HomeSectionType) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button loading={loading}>
          <Plus />
          {copy.homepage.addSection}
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {TYPES.map((type) => (
          <DropdownMenuItem key={type} onSelect={() => onAdd(type)}>
            {typeLabel(type)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function defaultContent(type: HomeSectionType): Record<string, unknown> {
  switch (type) {
    case "hero":
      return { imageKey: "content/hero-01.svg", heading: "" }
    case "image_banner":
      return { imageKey: "content/banner-01.svg" }
    case "editorial":
      return { body: "Write something worth reading." }
    case "feature_row":
      return {
        items: [
          { icon: "quality", label: "Made in Bangkok" },
          { icon: "shipping", label: "Tracked shipping" },
        ],
      }
    case "reviews":
      return { featuredOnly: true, limit: 6 }
    default:
      return {}
  }
}

function summarize(section: SectionRow): string {
  const c = section.content as Record<string, string | undefined>
  return c.heading ?? c.title ?? c.caption ?? c.body?.slice(0, 60) ?? ""
}

// ── Per-type form (spec §12.1: form matched to each type) ───────────

const splitLines = (value: string) =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)

function SectionDialog({
  section,
  onClose,
  onSaved,
}: {
  section: SectionRow
  onClose: () => void
  onSaved: () => void
}) {
  const [content, setContent] = useState<Record<string, unknown>>(section.content)
  const [isActive, setIsActive] = useState(section.isActive)
  const [validationError, setValidationError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () =>
      api.patch(`/v1/admin/home-sections/${section.id}`, {
        type: section.type,
        content,
        isActive,
      }),
    onSuccess: () => {
      toast(copy.common.saved)
      onSaved()
    },
    onError: (error) => toast(error.message, "error"),
  })

  const submit = () => {
    if (save.isPending) return
    const parsed = homeSectionContentSchemas[section.type].safeParse(content)
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      )
      return
    }
    setValidationError(null)
    save.mutate()
  }

  const patch = (changes: Record<string, unknown>) => setContent({ ...content, ...changes })
  const text = (key: string) => ({
    value: (content[key] as string | undefined) ?? "",
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      patch({ [key]: e.target.value || undefined }),
  })
  const f = copy.homepage.fields

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        size="lg"
        title={copy.homepage.editSection(typeLabel(section.type))}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              {copy.common.cancel}
            </Button>
            <Button loading={save.isPending} onClick={submit}>
              {copy.common.save}
            </Button>
          </>
        }
      >
        <Form onSubmit={submit}>
          {section.type === "hero" ? (
            <>
              <Field label={f.imageKey} required>
                <Input mono {...text("imageKey")} />
              </Field>
              <Field label={f.heading}>
                <Input {...text("heading")} />
              </Field>
              <Field label={f.subheading}>
                <Input {...text("subheading")} />
              </Field>
              <FormRow>
                <Field label={f.ctaLabel}>
                  <Input {...text("ctaLabel")} />
                </Field>
                <Field label={f.ctaHref}>
                  <Input {...text("ctaHref")} />
                </Field>
              </FormRow>
            </>
          ) : null}

          {section.type === "marquee" ? (
            <Field label={f.items}>
              <Textarea
                rows={4}
                value={((content.items as string[] | undefined) ?? []).join("\n")}
                onChange={(e) => patch({ items: splitLines(e.target.value) })}
              />
            </Field>
          ) : null}

          {section.type === "product_grid" ? (
            <>
              <Field label={f.title}>
                <Input {...text("title")} />
              </Field>
              <FormRow>
                <Field label={f.collectionSlug}>
                  <Input mono {...text("collectionSlug")} />
                </Field>
                <Field label={f.limit}>
                  <Input
                    mono
                    inputMode="numeric"
                    value={String((content.limit as number | undefined) ?? 8)}
                    onChange={(e) => patch({ limit: Number(e.target.value) || 8 })}
                  />
                </Field>
              </FormRow>
              <Field label={f.productSlugs}>
                <Input
                  mono
                  value={((content.productSlugs as string[] | undefined) ?? []).join(", ")}
                  onChange={(e) =>
                    patch({
                      productSlugs: e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </Field>
            </>
          ) : null}

          {section.type === "editorial" ? (
            <>
              <Field label={f.heading}>
                <Input {...text("heading")} />
              </Field>
              <Field label={f.body} required>
                <Textarea
                  rows={5}
                  value={(content.body as string | undefined) ?? ""}
                  onChange={(e) => patch({ body: e.target.value })}
                />
              </Field>
              <FormRow>
                <Field label={f.ctaLabel}>
                  <Input {...text("ctaLabel")} />
                </Field>
                <Field label={f.ctaHref}>
                  <Input {...text("ctaHref")} />
                </Field>
              </FormRow>
            </>
          ) : null}

          {section.type === "image_banner" ? (
            <>
              <Field label={f.imageKey} required>
                <Input mono {...text("imageKey")} />
              </Field>
              <Field label={f.caption}>
                <Input {...text("caption")} />
              </Field>
              <Field label={f.href}>
                <Input {...text("href")} />
              </Field>
            </>
          ) : null}

          {section.type === "feature_row" ? (
            <FeatureItemsEditor
              items={(content.items as FeatureItem[] | undefined) ?? []}
              onChange={(items) => patch({ items })}
            />
          ) : null}

          {section.type === "faq" ? (
            <>
              <Field label={f.title}>
                <Input {...text("title")} />
              </Field>
              <Field label={f.question}>
                <Input
                  mono
                  inputMode="numeric"
                  value={content.limit === undefined ? "" : String(content.limit)}
                  onChange={(e) =>
                    patch({ limit: e.target.value === "" ? undefined : Number(e.target.value) })
                  }
                />
              </Field>
            </>
          ) : null}

          {section.type === "reviews" ? (
            <>
              <Field label={f.title}>
                <Input {...text("title")} />
              </Field>
              <FormRow>
                <Field label={f.limit}>
                  <Input
                    mono
                    inputMode="numeric"
                    value={String((content.limit as number | undefined) ?? 6)}
                    onChange={(e) => patch({ limit: Number(e.target.value) || 6 })}
                  />
                </Field>
              </FormRow>
              <Checkbox
                label={f.featuredOnly}
                checked={(content.featuredOnly as boolean | undefined) ?? true}
                onCheckedChange={(checked) => patch({ featuredOnly: checked })}
              />
            </>
          ) : null}

          {section.type === "newsletter" ? (
            <>
              <Field label={f.heading}>
                <Input {...text("heading")} />
              </Field>
              <Field label={f.subheading}>
                <Input {...text("subheading")} />
              </Field>
            </>
          ) : null}

          {section.type === "gate" ? (
            <>
              <FormRow>
                <Field label={f.gateEffect}>
                  <Select
                    value={(content.effect as string | undefined) ?? "bloom"}
                    onValueChange={(value) => patch({ effect: value })}
                    options={GATE_EFFECT_OPTIONS}
                  />
                </Field>
                <Field label={f.gateDensity}>
                  <Select
                    value={(content.density as string | undefined) ?? "auto"}
                    onValueChange={(value) => patch({ density: value })}
                    options={GATE_DENSITY_OPTIONS}
                  />
                </Field>
              </FormRow>
              <Field label={f.gateNavItems} hint={f.gateNavItemsHint}>
                <Textarea
                  rows={5}
                  value={((content.navItems as string[] | undefined) ?? DEFAULT_NAV_ITEMS).join(
                    "\n",
                  )}
                  onChange={(e) => patch({ navItems: splitLines(e.target.value) })}
                />
              </Field>
              <Checkbox
                label={f.gateShowSubscribe}
                checked={(content.showSubscribe as boolean | undefined) ?? true}
                onCheckedChange={(checked) => patch({ showSubscribe: checked })}
              />
            </>
          ) : null}

          <Switch label={copy.common.active} checked={isActive} onCheckedChange={setIsActive} />

          <FormError>{validationError}</FormError>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

function FeatureItemsEditor({
  items,
  onChange,
}: {
  items: FeatureItem[]
  onChange: (items: FeatureItem[]) => void
}) {
  const f = copy.homepage.fields
  const update = (index: number, item: FeatureItem, changes: Partial<FeatureItem>) => {
    const next = [...items]
    next[index] = { ...item, ...changes }
    onChange(next)
  }
  return (
    <FormSection title={f.featureItems}>
      {items.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: positional editor rows
        <div className="feature-item" key={index}>
          <Select
            aria-label={f.icon}
            value={item.icon}
            onValueChange={(icon) => update(index, item, { icon })}
            options={FEATURE_ICON_OPTIONS}
          />
          <Input
            value={item.label}
            placeholder={f.label}
            aria-label={f.label}
            onChange={(e) => update(index, item, { label: e.target.value })}
          />
          <Input
            value={item.description ?? ""}
            placeholder={f.descriptionShort}
            aria-label={f.descriptionShort}
            onChange={(e) => update(index, item, { description: e.target.value || undefined })}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`${copy.common.remove} ${item.label || index + 1}`}
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            <X />
          </Button>
        </div>
      ))}
      {items.length < 4 ? (
        <div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onChange([...items, { icon: "star", label: "" }])}
          >
            <Plus />
            {copy.common.add}
          </Button>
        </div>
      ) : null}
    </FormSection>
  )
}
