import type { ListingView } from "@arthen/contracts"
import {
  Button,
  Checkbox,
  Field,
  IconPlus,
  IconTrash,
  Input,
  Select,
  Skeleton,
  Textarea,
  toast,
} from "@arthen/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { LoadError, ScreenHeader } from "@/components/shared"
import { TwoFactorEnroll } from "@/components/TwoFactorEnroll"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { useSession } from "@/lib/auth"

interface SiteSettingsRow {
  announcementItems: string[]
  announcementActive: boolean
  brandName: string
  tagline: string | null
  contactEmail: string | null
  contactPhone: string | null
  contactAddress: string | null
  socialLinks: { instagram?: string; tiktok?: string; line?: string; facebook?: string }
  defaultSeoTitle: string | null
  defaultSeoDescription: string | null
  ogImageR2Key: string | null
  shippingNote: string | null
  dbdBadgeR2Key: string | null
  dbdBadgeUrl: string | null
  listingViews: ListingView[]
}

const SORTS: ListingView["sort"][] = ["featured", "newest", "price_asc", "price_desc"]

export function SettingsScreen() {
  const queryClient = useQueryClient()
  const settings = useQuery({
    queryKey: ["site-settings"],
    queryFn: () => api.get<SiteSettingsRow>("/v1/admin/site"),
  })

  if (settings.isPending) {
    return (
      <div className="adm-screen" aria-busy="true">
        <ScreenHeader title={copy.settings.title} />
        <Skeleton height="24rem" />
      </div>
    )
  }
  if (settings.isError) {
    return (
      <div className="adm-screen">
        <ScreenHeader title={copy.settings.title} />
        <LoadError retry={() => settings.refetch()} />
      </div>
    )
  }
  return (
    <SettingsForm
      initial={settings.data}
      onSaved={() => queryClient.invalidateQueries({ queryKey: ["site-settings"] })}
    />
  )
}

function SettingsForm({ initial, onSaved }: { initial: SiteSettingsRow; onSaved: () => void }) {
  const [form, setForm] = useState(initial)
  useEffect(() => setForm(initial), [initial])

  const save = useMutation({
    mutationFn: () =>
      api.patch("/v1/admin/site", {
        announcementItems: form.announcementItems,
        announcementActive: form.announcementActive,
        brandName: form.brandName,
        tagline: form.tagline,
        contactEmail: form.contactEmail,
        contactPhone: form.contactPhone,
        contactAddress: form.contactAddress,
        socialLinks: Object.fromEntries(
          Object.entries(form.socialLinks).filter(([, value]) => value),
        ),
        defaultSeoTitle: form.defaultSeoTitle,
        defaultSeoDescription: form.defaultSeoDescription,
        ogImageKey: form.ogImageR2Key,
        shippingNote: form.shippingNote,
        dbdBadgeKey: form.dbdBadgeR2Key,
        dbdBadgeUrl: form.dbdBadgeUrl,
        listingViews: form.listingViews,
      }),
    onSuccess: () => {
      toast(copy.common.saved)
      onSaved()
    },
    onError: (error) => toast(error.message, "error"),
  })

  const setSocial = (key: keyof SiteSettingsRow["socialLinks"], value: string) =>
    setForm({ ...form, socialLinks: { ...form.socialLinks, [key]: value || undefined } })

  const setView = (index: number, patch: Partial<ListingView>) =>
    setForm({
      ...form,
      listingViews: form.listingViews.map((view, i) =>
        i === index ? { ...view, ...patch } : view,
      ),
    })

  return (
    <div className="adm-screen" data-hook="settings">
      <ScreenHeader title={copy.settings.title}>
        <Button loading={save.isPending} onClick={() => save.mutate()}>
          {copy.common.save}
        </Button>
      </ScreenHeader>

      <div className="adm-editor-grid">
        <section className="adm-panel adm-form">
          <h2 className="adm-panel-title">{copy.settings.announcement}</h2>
          <Field label={copy.settings.announcementItems}>
            {(props) => (
              <Textarea
                {...props}
                rows={3}
                value={form.announcementItems.join("\n")}
                onChange={(e) =>
                  setForm({
                    ...form,
                    announcementItems: e.target.value
                      .split("\n")
                      .map((line) => line.trim())
                      .filter(Boolean),
                  })
                }
              />
            )}
          </Field>
          <Checkbox
            label={copy.settings.announcementActive}
            checked={form.announcementActive}
            onChange={(e) => setForm({ ...form, announcementActive: e.target.checked })}
          />

          <h2 className="adm-panel-title">{copy.settings.brand}</h2>
          <div className="adm-form-row">
            <Field label={copy.settings.brandName} required>
              {(props) => (
                <Input
                  {...props}
                  value={form.brandName}
                  onChange={(e) => setForm({ ...form, brandName: e.target.value })}
                />
              )}
            </Field>
            <Field label={copy.settings.tagline}>
              {(props) => (
                <Input
                  {...props}
                  value={form.tagline ?? ""}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value || null })}
                />
              )}
            </Field>
          </div>

          <h2 className="adm-panel-title">{copy.settings.contact}</h2>
          <div className="adm-form-row">
            <Field label={copy.settings.email}>
              {(props) => (
                <Input
                  {...props}
                  type="email"
                  value={form.contactEmail ?? ""}
                  onChange={(e) => setForm({ ...form, contactEmail: e.target.value || null })}
                />
              )}
            </Field>
            <Field label={copy.settings.phone}>
              {(props) => (
                <Input
                  {...props}
                  value={form.contactPhone ?? ""}
                  onChange={(e) => setForm({ ...form, contactPhone: e.target.value || null })}
                />
              )}
            </Field>
          </div>
          <Field label={copy.settings.address}>
            {(props) => (
              <Textarea
                {...props}
                rows={2}
                value={form.contactAddress ?? ""}
                onChange={(e) => setForm({ ...form, contactAddress: e.target.value || null })}
              />
            )}
          </Field>
          <Field label={copy.settings.shippingNote}>
            {(props) => (
              <Textarea
                {...props}
                rows={2}
                value={form.shippingNote ?? ""}
                onChange={(e) => setForm({ ...form, shippingNote: e.target.value || null })}
              />
            )}
          </Field>
        </section>

        <section className="adm-panel adm-form">
          <h2 className="adm-panel-title">{copy.settings.social}</h2>
          {(["instagram", "tiktok", "line", "facebook"] as const).map((network) => (
            <Field key={network} label={network}>
              {(props) => (
                <Input
                  {...props}
                  type="url"
                  value={form.socialLinks[network] ?? ""}
                  onChange={(e) => setSocial(network, e.target.value)}
                />
              )}
            </Field>
          ))}

          <h2 className="adm-panel-title">{copy.settings.seo}</h2>
          <Field label={copy.settings.seoTitle}>
            {(props) => (
              <Input
                {...props}
                value={form.defaultSeoTitle ?? ""}
                onChange={(e) => setForm({ ...form, defaultSeoTitle: e.target.value || null })}
              />
            )}
          </Field>
          <Field label={copy.settings.seoDescription}>
            {(props) => (
              <Textarea
                {...props}
                rows={2}
                value={form.defaultSeoDescription ?? ""}
                onChange={(e) =>
                  setForm({ ...form, defaultSeoDescription: e.target.value || null })
                }
              />
            )}
          </Field>
          <Field label={copy.settings.ogImage}>
            {(props) => (
              <Input
                {...props}
                value={form.ogImageR2Key ?? ""}
                onChange={(e) => setForm({ ...form, ogImageR2Key: e.target.value || null })}
              />
            )}
          </Field>

          <h2 className="adm-panel-title">{copy.settings.dbd}</h2>
          <div className="adm-form-row">
            <Field label={copy.settings.dbdKey}>
              {(props) => (
                <Input
                  {...props}
                  value={form.dbdBadgeR2Key ?? ""}
                  onChange={(e) => setForm({ ...form, dbdBadgeR2Key: e.target.value || null })}
                />
              )}
            </Field>
            <Field label={copy.settings.dbdUrl}>
              {(props) => (
                <Input
                  {...props}
                  type="url"
                  value={form.dbdBadgeUrl ?? ""}
                  onChange={(e) => setForm({ ...form, dbdBadgeUrl: e.target.value || null })}
                />
              )}
            </Field>
          </div>
        </section>

        <section className="adm-panel adm-form">
          <h2 className="adm-panel-title">{copy.settings.listingViews}</h2>
          <p className="adm-muted">{copy.settings.listingViewsHelp}</p>
          {form.listingViews.map((view, index) => (
            // Rows have no id of their own and reorder only by the buttons
            // below, so position is the only stable key there is.
            // biome-ignore lint/suspicious/noArrayIndexKey: no stable id on a jsonb row
            <div className="adm-listing-view" key={index}>
              <div className="adm-form-row">
                <Field label={copy.settings.listingViewLabel} required>
                  {(props) => (
                    <Input
                      {...props}
                      value={view.label}
                      maxLength={24}
                      onChange={(e) => setView(index, { label: e.target.value })}
                    />
                  )}
                </Field>
                <Field label={copy.settings.listingViewSort}>
                  {(props) => (
                    <Select
                      {...props}
                      value={view.sort}
                      onChange={(e) =>
                        setView(index, { sort: e.target.value as ListingView["sort"] })
                      }
                    >
                      {SORTS.map((sort) => (
                        <option key={sort} value={sort}>
                          {copy.settings.listingViewSorts[sort]}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
              <div className="adm-listing-view-foot">
                <Checkbox
                  label={copy.settings.listingViewFeatured}
                  checked={view.featuredOnly}
                  onChange={(e) => setView(index, { featuredOnly: e.target.checked })}
                />
                <Button
                  variant="ghost"
                  disabled={form.listingViews.length <= 1}
                  aria-label={copy.settings.listingViewRemove}
                  onClick={() =>
                    setForm({
                      ...form,
                      listingViews: form.listingViews.filter((_, i) => i !== index),
                    })
                  }
                >
                  <IconTrash size={16} />
                </Button>
              </div>
            </div>
          ))}
          <div>
            <Button
              variant="secondary"
              disabled={form.listingViews.length >= 6}
              onClick={() =>
                setForm({
                  ...form,
                  listingViews: [
                    ...form.listingViews,
                    { label: "", sort: "featured", featuredOnly: false },
                  ],
                })
              }
            >
              <IconPlus size={16} />
              {copy.settings.listingViewAdd}
            </Button>
          </div>
        </section>

        <SecurityPanel />
      </div>
    </div>
  )
}

/**
 * Voluntary TOTP enrolment. Production forces this through a full-screen gate,
 * but that gate only fires for an account without 2FA — this is the way in
 * before it applies, and the only way at all in development.
 */
function SecurityPanel() {
  const session = useSession()
  const [enrolling, setEnrolling] = useState(false)
  const enabled = (session.data?.user as { twoFactorEnabled?: boolean } | undefined)
    ?.twoFactorEnabled

  return (
    <section className="adm-panel adm-form" data-hook="two-factor">
      <h2 className="adm-panel-title">{copy.twoFactor.manageTitle}</h2>
      {enabled ? (
        <p className="adm-muted">{copy.twoFactor.enabledBadge}</p>
      ) : enrolling ? (
        <TwoFactorEnroll embedded />
      ) : (
        <>
          <p className="adm-muted">{copy.twoFactor.setupIntro}</p>
          <div>
            <Button onClick={() => setEnrolling(true)}>{copy.twoFactor.setupTitle}</Button>
          </div>
        </>
      )}
    </section>
  )
}
