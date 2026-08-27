import {
  FEATURE_ICONS,
  HOME_SECTION_TYPES,
  type HomeSectionType,
  homeSectionContentSchemas,
} from "@arthen/contracts"
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  Field,
  IconExternal,
  Input,
  Select,
  Skeleton,
  Textarea,
  toast,
} from "@arthen/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { ConfirmButton, LoadError, ScreenHeader, SortableList } from "@/components/shared"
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

// Contract-driven so a new type can never be silently missing from the picker.
const TYPES: readonly HomeSectionType[] = HOME_SECTION_TYPES

export function HomepageScreen() {
  const queryClient = useQueryClient()
  const sections = useQuery({
    queryKey: ["home-sections"],
    queryFn: () => api.get<{ items: SectionRow[] }>("/v1/admin/home-sections"),
  })
  const [editing, setEditing] = useState<SectionRow | null>(null)
  const [addType, setAddType] = useState<HomeSectionType | "">("")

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
      setAddType("")
    },
    onError: (error) => toast(error.message, "error"),
  })

  return (
    <div className="adm-screen" data-hook="homepage-builder">
      <ScreenHeader title={copy.homepage.title}>
        <a
          href={STOREFRONT_URL}
          target="_blank"
          rel="noreferrer"
          className="ui-button ui-button--secondary ui-button--sm"
        >
          <IconExternal size={14} /> {copy.homepage.preview}
        </a>
      </ScreenHeader>
      <p className="adm-muted">{copy.homepage.intro}</p>

      <div className="adm-add-section">
        <Select value={addType} onChange={(e) => setAddType(e.target.value as HomeSectionType)}>
          <option value="">{copy.homepage.addSection}…</option>
          {TYPES.map((type) => (
            <option key={type} value={type}>
              {copy.homepage.sectionTypes[type] ?? type}
            </option>
          ))}
        </Select>
        <Button size="sm" disabled={!addType} onClick={() => addType && add.mutate(addType)}>
          {copy.common.add}
        </Button>
      </div>

      {sections.isPending ? (
        <Skeleton height="16rem" />
      ) : sections.isError ? (
        <LoadError retry={() => sections.refetch()} />
      ) : (
        <SortableList
          items={sections.data.items}
          onReorder={(ids) => reorder.mutate(ids)}
          renderItem={(section) => (
            <div className="adm-section-row">
              <div className="adm-section-info">
                <span className="adm-section-type">
                  {copy.homepage.sectionTypes[section.type] ?? section.type}
                </span>
                <span className="adm-muted">{summarize(section)}</span>
              </div>
              <Badge tone={section.isActive ? "success" : "neutral"}>
                {section.isActive ? copy.common.active : copy.common.inactive}
              </Badge>
              <div className="adm-btn-row">
                <Button size="sm" variant="secondary" onClick={() => setEditing(section)}>
                  {copy.common.edit}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => toggle.mutate(section)}>
                  {section.isActive ? copy.common.inactive : copy.common.active}
                </Button>
                <ConfirmButton
                  label={copy.common.delete}
                  title={copy.common.confirmDeleteTitle}
                  body={copy.common.confirmDeleteBody(
                    copy.homepage.sectionTypes[section.type] ?? section.type,
                  )}
                  onConfirm={() => remove.mutateAsync(section.id)}
                />
              </div>
            </div>
          )}
        />
      )}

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

  const text = (key: string) => ({
    value: (content[key] as string | undefined) ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setContent({ ...content, [key]: e.target.value || undefined }),
  })
  const f = copy.homepage.fields

  return (
    <Dialog
      open
      onClose={onClose}
      title={copy.homepage.editSection(copy.homepage.sectionTypes[section.type] ?? section.type)}
      className="adm-wide-dialog"
    >
      <div className="adm-form">
        {section.type === "hero" ? (
          <>
            <Field label={f.imageKey} required>
              {(props) => <Input {...props} {...text("imageKey")} />}
            </Field>
            <Field label={f.heading}>{(props) => <Input {...props} {...text("heading")} />}</Field>
            <Field label={f.subheading}>
              {(props) => <Input {...props} {...text("subheading")} />}
            </Field>
            <div className="adm-form-row">
              <Field label={f.ctaLabel}>
                {(props) => <Input {...props} {...text("ctaLabel")} />}
              </Field>
              <Field label={f.ctaHref}>
                {(props) => <Input {...props} {...text("ctaHref")} />}
              </Field>
            </div>
          </>
        ) : null}

        {section.type === "marquee" ? (
          <Field label={f.items}>
            {(props) => (
              <Textarea
                {...props}
                rows={4}
                value={((content.items as string[] | undefined) ?? []).join("\n")}
                onChange={(e) =>
                  setContent({
                    ...content,
                    items: e.target.value
                      .split("\n")
                      .map((line) => line.trim())
                      .filter(Boolean),
                  })
                }
              />
            )}
          </Field>
        ) : null}

        {section.type === "product_grid" ? (
          <>
            <Field label={f.title}>{(props) => <Input {...props} {...text("title")} />}</Field>
            <div className="adm-form-row">
              <Field label={f.collectionSlug}>
                {(props) => <Input {...props} {...text("collectionSlug")} />}
              </Field>
              <Field label={f.limit}>
                {(props) => (
                  <Input
                    {...props}
                    inputMode="numeric"
                    value={String((content.limit as number | undefined) ?? 8)}
                    onChange={(e) => setContent({ ...content, limit: Number(e.target.value) || 8 })}
                  />
                )}
              </Field>
            </div>
            <Field label={f.productSlugs}>
              {(props) => (
                <Input
                  {...props}
                  value={((content.productSlugs as string[] | undefined) ?? []).join(", ")}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      productSlugs: e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                />
              )}
            </Field>
          </>
        ) : null}

        {section.type === "editorial" ? (
          <>
            <Field label={f.heading}>{(props) => <Input {...props} {...text("heading")} />}</Field>
            <Field label={f.body} required>
              {(props) => (
                <Textarea
                  {...props}
                  rows={5}
                  value={(content.body as string | undefined) ?? ""}
                  onChange={(e) => setContent({ ...content, body: e.target.value })}
                />
              )}
            </Field>
            <div className="adm-form-row">
              <Field label={f.ctaLabel}>
                {(props) => <Input {...props} {...text("ctaLabel")} />}
              </Field>
              <Field label={f.ctaHref}>
                {(props) => <Input {...props} {...text("ctaHref")} />}
              </Field>
            </div>
          </>
        ) : null}

        {section.type === "image_banner" ? (
          <>
            <Field label={f.imageKey} required>
              {(props) => <Input {...props} {...text("imageKey")} />}
            </Field>
            <Field label={f.caption}>{(props) => <Input {...props} {...text("caption")} />}</Field>
            <Field label={f.href}>{(props) => <Input {...props} {...text("href")} />}</Field>
          </>
        ) : null}

        {section.type === "feature_row" ? (
          <FeatureItemsEditor
            items={(content.items as { icon: string; label: string; description?: string }[]) ?? []}
            onChange={(items) => setContent({ ...content, items })}
          />
        ) : null}

        {section.type === "faq" ? (
          <>
            <Field label={f.title}>{(props) => <Input {...props} {...text("title")} />}</Field>
            <Field label={f.question}>
              {(props) => (
                <Input
                  {...props}
                  inputMode="numeric"
                  value={content.limit === undefined ? "" : String(content.limit)}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      limit: e.target.value === "" ? undefined : Number(e.target.value),
                    })
                  }
                />
              )}
            </Field>
          </>
        ) : null}

        {section.type === "reviews" ? (
          <>
            <Field label={f.title}>{(props) => <Input {...props} {...text("title")} />}</Field>
            <div className="adm-form-row">
              <Checkbox
                label={f.featuredOnly}
                checked={(content.featuredOnly as boolean | undefined) ?? true}
                onChange={(e) => setContent({ ...content, featuredOnly: e.target.checked })}
              />
              <Field label={f.limit}>
                {(props) => (
                  <Input
                    {...props}
                    inputMode="numeric"
                    value={String((content.limit as number | undefined) ?? 6)}
                    onChange={(e) => setContent({ ...content, limit: Number(e.target.value) || 6 })}
                  />
                )}
              </Field>
            </div>
          </>
        ) : null}

        {section.type === "newsletter" ? (
          <>
            <Field label={f.heading}>{(props) => <Input {...props} {...text("heading")} />}</Field>
            <Field label={f.subheading}>
              {(props) => <Input {...props} {...text("subheading")} />}
            </Field>
          </>
        ) : null}

        {section.type === "gate" ? (
          <>
            <div className="adm-form-row">
              <Field label={f.gateEffect}>
                {(props) => (
                  <Select
                    {...props}
                    value={(content.effect as string | undefined) ?? "bloom"}
                    onChange={(e) => setContent({ ...content, effect: e.target.value })}
                  >
                    <option value="bloom">{f.gateEffectBloom}</option>
                    <option value="none">{f.gateEffectNone}</option>
                  </Select>
                )}
              </Field>
              <Field label={f.gateDensity}>
                {(props) => (
                  <Select
                    {...props}
                    value={(content.density as string | undefined) ?? "auto"}
                    onChange={(e) => setContent({ ...content, density: e.target.value })}
                  >
                    <option value="auto">auto</option>
                    <option value="low">low</option>
                    <option value="high">high</option>
                  </Select>
                )}
              </Field>
            </div>
            <Field label={f.gateNavItems} hint={f.gateNavItemsHint}>
              {(props) => (
                <Textarea
                  {...props}
                  rows={5}
                  value={(
                    (content.navItems as string[] | undefined) ?? [
                      "shop",
                      "lookbook",
                      "archive",
                      "about",
                      "contact",
                    ]
                  ).join("\n")}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      navItems: e.target.value
                        .split("\n")
                        .map((line) => line.trim())
                        .filter(Boolean),
                    })
                  }
                />
              )}
            </Field>
            <Checkbox
              label={f.gateShowSubscribe}
              checked={(content.showSubscribe as boolean | undefined) ?? true}
              onChange={(e) => setContent({ ...content, showSubscribe: e.target.checked })}
            />
          </>
        ) : null}

        <Checkbox
          label={copy.common.active}
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
        />

        {validationError ? (
          <p className="adm-form-error" role="alert">
            {validationError}
          </p>
        ) : null}

        <div className="adm-btn-row">
          <Button loading={save.isPending} onClick={submit}>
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

function FeatureItemsEditor({
  items,
  onChange,
}: {
  items: { icon: string; label: string; description?: string }[]
  onChange: (items: { icon: string; label: string; description?: string }[]) => void
}) {
  const f = copy.homepage.fields
  return (
    <fieldset className="adm-fieldset">
      <legend>{f.featureItems}</legend>
      {items.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: positional editor rows
        <div className="adm-feature-item-row" key={index}>
          <Select
            value={item.icon}
            aria-label={f.icon}
            onChange={(e) => {
              const next = [...items]
              next[index] = { ...item, icon: e.target.value }
              onChange(next)
            }}
          >
            {FEATURE_ICONS.map((icon) => (
              <option key={icon} value={icon}>
                {icon}
              </option>
            ))}
          </Select>
          <Input
            value={item.label}
            placeholder={f.label}
            aria-label={f.label}
            onChange={(e) => {
              const next = [...items]
              next[index] = { ...item, label: e.target.value }
              onChange(next)
            }}
          />
          <Input
            value={item.description ?? ""}
            placeholder={f.descriptionShort}
            aria-label={f.descriptionShort}
            onChange={(e) => {
              const next = [...items]
              next[index] = { ...item, description: e.target.value || undefined }
              onChange(next)
            }}
          />
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            {copy.common.remove}
          </Button>
        </div>
      ))}
      {items.length < 4 ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => onChange([...items, { icon: "star", label: "" }])}
        >
          {copy.common.add}
        </Button>
      ) : null}
    </fieldset>
  )
}
