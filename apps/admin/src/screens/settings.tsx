import type { ListingView } from "@arthen/contracts"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useSearch } from "@tanstack/react-router"
import { Plus, Save, ShieldCheck, Trash } from "lucide-react"
import { useState } from "react"
import { TwoFactorEnroll } from "@/components/TwoFactorEnroll"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Field,
  FormRow,
  FormSection,
  Input,
  PageHeader,
  QueryView,
  Select,
  type SelectOption,
  Skeleton,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { useHotkey } from "@/hooks/use-hotkey"
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes"
import { api } from "@/lib/api"
import { useSession } from "@/lib/auth"
import { CoverTab } from "@/screens/cover"
import { MaintenanceTab } from "@/screens/maintenance"
import { ShippingTab } from "@/screens/shipping"

type SocialNetwork = "instagram" | "tiktok" | "line" | "facebook"

const NETWORKS: SocialNetwork[] = ["instagram", "tiktok", "line", "facebook"]

/** Brand spellings of the networks — proper names, not translatable copy. */
const NETWORK_LABELS: Record<SocialNetwork, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  line: "LINE",
  facebook: "Facebook",
}

interface SiteSettingsRow {
  announcementItems: string[]
  announcementActive: boolean
  brandName: string
  tagline: string | null
  contactEmail: string | null
  contactPhone: string | null
  contactAddress: string | null
  socialLinks: Partial<Record<SocialNetwork, string>>
  defaultSeoTitle: string | null
  defaultSeoDescription: string | null
  ogImageR2Key: string | null
  shippingNote: string | null
  dbdBadgeR2Key: string | null
  dbdBadgeUrl: string | null
  listingViews: ListingView[]
}

/** The operator's working copy: every nullable text field becomes a string. */
interface FormState {
  announcementText: string
  announcementActive: boolean
  brandName: string
  tagline: string
  contactEmail: string
  contactPhone: string
  contactAddress: string
  socialLinks: Record<SocialNetwork, string>
  defaultSeoTitle: string
  defaultSeoDescription: string
  ogImageKey: string
  shippingNote: string
  dbdBadgeKey: string
  dbdBadgeUrl: string
  listingViews: ListingView[]
}

const SORTS: ListingView["sort"][] = ["featured", "newest", "price_asc", "price_desc"]
const SORT_OPTIONS: SelectOption[] = SORTS.map((sort) => ({
  value: sort,
  label: copy.settings.listingViewSorts[sort],
}))
const MAX_VIEWS = 6

type TabKey = keyof typeof copy.settings.tabs
const TAB_KEYS: TabKey[] = [
  "general",
  "socialSeo",
  "cover",
  "shop",
  "shipping",
  "maintenance",
  "security",
]

const toForm = (row: SiteSettingsRow): FormState => ({
  announcementText: row.announcementItems.join("\n"),
  announcementActive: row.announcementActive,
  brandName: row.brandName,
  tagline: row.tagline ?? "",
  contactEmail: row.contactEmail ?? "",
  contactPhone: row.contactPhone ?? "",
  contactAddress: row.contactAddress ?? "",
  socialLinks: {
    instagram: row.socialLinks.instagram ?? "",
    tiktok: row.socialLinks.tiktok ?? "",
    line: row.socialLinks.line ?? "",
    facebook: row.socialLinks.facebook ?? "",
  },
  defaultSeoTitle: row.defaultSeoTitle ?? "",
  defaultSeoDescription: row.defaultSeoDescription ?? "",
  ogImageKey: row.ogImageR2Key ?? "",
  shippingNote: row.shippingNote ?? "",
  dbdBadgeKey: row.dbdBadgeR2Key ?? "",
  dbdBadgeUrl: row.dbdBadgeUrl ?? "",
  listingViews: row.listingViews,
})

const announcementLines = (text: string): string[] =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)

export function SettingsScreen() {
  const queryClient = useQueryClient()
  const settings = useQuery({
    queryKey: ["site-settings"],
    queryFn: () => api.get<SiteSettingsRow>("/v1/admin/site"),
  })

  return (
    <div className="screen" data-hook="settings">
      <QueryView query={settings} skeleton={<SettingsSkeleton />}>
        {(data) => (
          <SettingsForm
            initial={data}
            onSaved={() => queryClient.invalidateQueries({ queryKey: ["site-settings"] })}
          />
        )}
      </QueryView>
    </div>
  )
}

function SettingsSkeleton() {
  return (
    <div className="screen" aria-busy="true">
      <PageHeader title={copy.settings.title} description={copy.settings.subtitle} />
      <Skeleton height="2.5rem" width="24rem" />
      <Skeleton height="24rem" />
    </div>
  )
}

function SettingsForm({ initial, onSaved }: { initial: SiteSettingsRow; onSaved: () => void }) {
  // Only the baseline moves on save, so a refetch never clobbers in-progress edits.
  const [baseline, setBaseline] = useState<FormState>(() => toForm(initial))
  const [form, setForm] = useState<FormState>(baseline)
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline)
  useUnsavedChanges(dirty)
  const search = useSearch({ from: "/settings" })
  const initialTab = TAB_KEYS.includes(search.tab as TabKey) ? (search.tab as TabKey) : "general"

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const setSocial = (network: SocialNetwork, value: string) =>
    setForm((current) => ({
      ...current,
      socialLinks: { ...current.socialLinks, [network]: value },
    }))

  const setView = (index: number, patch: Partial<ListingView>) =>
    setForm((current) => ({
      ...current,
      listingViews: current.listingViews.map((view, i) =>
        i === index ? { ...view, ...patch } : view,
      ),
    }))

  const save = useMutation({
    mutationFn: () =>
      api.patch("/v1/admin/site", {
        announcementItems: announcementLines(form.announcementText),
        announcementActive: form.announcementActive,
        brandName: form.brandName,
        tagline: form.tagline || null,
        contactEmail: form.contactEmail || null,
        contactPhone: form.contactPhone || null,
        contactAddress: form.contactAddress || null,
        socialLinks: Object.fromEntries(
          Object.entries(form.socialLinks).filter(([, value]) => value),
        ),
        defaultSeoTitle: form.defaultSeoTitle || null,
        defaultSeoDescription: form.defaultSeoDescription || null,
        ogImageKey: form.ogImageKey || null,
        shippingNote: form.shippingNote || null,
        dbdBadgeKey: form.dbdBadgeKey || null,
        dbdBadgeUrl: form.dbdBadgeUrl || null,
        listingViews: form.listingViews,
      }),
    onSuccess: () => {
      toast(copy.common.saved)
      setBaseline(form)
      onSaved()
    },
    onError: (error) => toast(error.message, "error"),
  })

  const canSave = dirty && !save.isPending
  useHotkey("s", () => canSave && save.mutate(), { mod: true })

  return (
    <>
      <PageHeader
        title={copy.settings.title}
        description={copy.settings.subtitle}
        meta={
          dirty ? (
            <Badge tone="warn" dot>
              {copy.common.unsavedChanges}
            </Badge>
          ) : null
        }
        actions={
          <Button disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>
            <Save />
            {copy.common.save}
          </Button>
        }
      />

      {/* Keyed on the address so a palette jump to another tab re-mounts the
          tab strip; the form state lives above it and survives. */}
      <Tabs key={initialTab} defaultValue={initialTab}>
        <TabsList aria-label={copy.settings.title}>
          {TAB_KEYS.map((key) => (
            <TabsTrigger key={key} value={key}>
              {copy.settings.tabs[key]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="general" className="settings-tab">
          <Card>
            <CardHeader title={copy.settings.announcement} />
            <CardContent>
              <Field label={copy.settings.announcementItems}>
                <Textarea
                  rows={3}
                  value={form.announcementText}
                  onChange={(e) => set("announcementText", e.target.value)}
                />
              </Field>
              <Switch
                label={copy.settings.announcementActive}
                checked={form.announcementActive}
                onCheckedChange={(checked) => set("announcementActive", checked)}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={copy.settings.brand} />
            <CardContent>
              <FormRow>
                <Field label={copy.settings.brandName} required>
                  <Input
                    value={form.brandName}
                    onChange={(e) => set("brandName", e.target.value)}
                  />
                </Field>
                <Field label={copy.settings.tagline}>
                  <Input value={form.tagline} onChange={(e) => set("tagline", e.target.value)} />
                </Field>
              </FormRow>
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={copy.settings.contact} />
            <CardContent>
              <FormRow>
                <Field label={copy.settings.email}>
                  <Input
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) => set("contactEmail", e.target.value)}
                  />
                </Field>
                <Field label={copy.settings.phone}>
                  <Input
                    value={form.contactPhone}
                    onChange={(e) => set("contactPhone", e.target.value)}
                  />
                </Field>
              </FormRow>
              <Field label={copy.settings.address}>
                <Textarea
                  rows={2}
                  value={form.contactAddress}
                  onChange={(e) => set("contactAddress", e.target.value)}
                />
              </Field>
              <Field label={copy.settings.shippingNote}>
                <Textarea
                  rows={2}
                  value={form.shippingNote}
                  onChange={(e) => set("shippingNote", e.target.value)}
                />
              </Field>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="socialSeo" className="settings-tab">
          <Card>
            <CardHeader title={copy.settings.social} />
            <CardContent>
              {NETWORKS.map((network) => (
                <Field key={network} label={NETWORK_LABELS[network]}>
                  <Input
                    type="url"
                    value={form.socialLinks[network]}
                    onChange={(e) => setSocial(network, e.target.value)}
                  />
                </Field>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={copy.settings.seo} />
            <CardContent>
              <Field label={copy.settings.seoTitle}>
                <Input
                  value={form.defaultSeoTitle}
                  onChange={(e) => set("defaultSeoTitle", e.target.value)}
                />
              </Field>
              <Field label={copy.settings.seoDescription}>
                <Textarea
                  rows={2}
                  value={form.defaultSeoDescription}
                  onChange={(e) => set("defaultSeoDescription", e.target.value)}
                />
              </Field>
              <Field label={copy.settings.ogImage}>
                <Input
                  mono
                  value={form.ogImageKey}
                  onChange={(e) => set("ogImageKey", e.target.value)}
                />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={copy.settings.dbd} />
            <CardContent>
              <FormRow>
                <Field label={copy.settings.dbdKey}>
                  <Input
                    mono
                    value={form.dbdBadgeKey}
                    onChange={(e) => set("dbdBadgeKey", e.target.value)}
                  />
                </Field>
                <Field label={copy.settings.dbdUrl}>
                  <Input
                    type="url"
                    value={form.dbdBadgeUrl}
                    onChange={(e) => set("dbdBadgeUrl", e.target.value)}
                  />
                </Field>
              </FormRow>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="shop" className="settings-tab">
          <Card>
            <CardHeader
              title={copy.settings.listingViews}
              description={copy.settings.listingViewsHelp}
            />
            <CardContent>
              {form.listingViews.map((view, index) => (
                // Rows have no id of their own and never reorder, so position
                // is the only stable key there is.
                // biome-ignore lint/suspicious/noArrayIndexKey: no stable id on a jsonb row
                <FormSection key={index} title={copy.settings.listingView(index + 1)}>
                  <FormRow>
                    <Field label={copy.settings.listingViewLabel} required>
                      <Input
                        value={view.label}
                        maxLength={24}
                        onChange={(e) => setView(index, { label: e.target.value })}
                      />
                    </Field>
                    <Field label={copy.settings.listingViewSort}>
                      <Select
                        value={view.sort}
                        onValueChange={(value) =>
                          setView(index, { sort: value as ListingView["sort"] })
                        }
                        options={SORT_OPTIONS}
                      />
                    </Field>
                  </FormRow>
                  <div className="split">
                    <Switch
                      label={copy.settings.listingViewFeatured}
                      checked={view.featuredOnly}
                      onCheckedChange={(checked) => setView(index, { featuredOnly: checked })}
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={form.listingViews.length <= 1}
                      aria-label={`${copy.settings.listingViewRemove} ${index + 1}`}
                      onClick={() =>
                        set(
                          "listingViews",
                          form.listingViews.filter((_, i) => i !== index),
                        )
                      }
                    >
                      <Trash />
                    </Button>
                  </div>
                </FormSection>
              ))}
              <div>
                <Button
                  variant="secondary"
                  disabled={form.listingViews.length >= MAX_VIEWS}
                  onClick={() =>
                    set("listingViews", [
                      ...form.listingViews,
                      { label: "", sort: "featured", featuredOnly: false },
                    ])
                  }
                >
                  <Plus />
                  {copy.settings.listingViewAdd}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="cover" className="settings-tab">
          <CoverTab />
        </TabsContent>

        <TabsContent value="shipping" className="settings-tab">
          <ShippingTab />
        </TabsContent>

        <TabsContent value="maintenance" className="settings-tab">
          <MaintenanceTab />
        </TabsContent>

        <TabsContent value="security" className="settings-tab">
          <SecurityCard />
        </TabsContent>
      </Tabs>
    </>
  )
}

/**
 * Voluntary TOTP enrolment. Production forces this through a full-screen gate,
 * but that gate only fires for an account without 2FA — this is the way in
 * before it applies, and the only way at all in development.
 */
function SecurityCard() {
  const session = useSession()
  const [enrolling, setEnrolling] = useState(false)
  const enabled = Boolean(
    (session.data?.user as { twoFactorEnabled?: boolean } | undefined)?.twoFactorEnabled,
  )

  return (
    <Card data-hook="two-factor">
      <CardHeader
        title={copy.twoFactor.manageTitle}
        description={copy.twoFactor.manageIntro}
        actions={
          <Badge tone={enabled ? "success" : "neutral"} dot>
            {enabled ? copy.twoFactor.enabled : copy.twoFactor.notEnabled}
          </Badge>
        }
      />
      <CardContent>
        {enabled ? (
          <p className="muted">{copy.twoFactor.enabledBadge}</p>
        ) : enrolling ? (
          <TwoFactorEnroll embedded />
        ) : (
          <>
            <p className="muted">{copy.twoFactor.setupIntro}</p>
            <div>
              <Button onClick={() => setEnrolling(true)}>
                <ShieldCheck />
                {copy.twoFactor.setupTitle}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
