import type { Cover } from "@arthen/contracts"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ExternalLink, Plus, Save, X } from "lucide-react"
import { useState } from "react"
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  Field,
  Input,
  QueryView,
  Select,
  type SelectOption,
  Skeleton,
  Switch,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { STOREFRONT_URL } from "@/lib/image"

/**
 * The cover — the whole homepage.
 *
 * This replaces the ten-type homepage builder. Nine of those types had editors
 * and renderers that no route ever reached; the one that mattered was the gate,
 * and it is four fields.
 */

interface SiteSettingsRow {
  cover: Cover
}

const EFFECT_OPTIONS: SelectOption[] = [
  { value: "bloom", label: copy.cover.effectBloom },
  { value: "none", label: copy.cover.effectNone },
]

const DENSITY_OPTIONS: SelectOption[] = [
  { value: "auto", label: copy.cover.densityAuto },
  { value: "low", label: copy.cover.densityLow },
  { value: "high", label: copy.cover.densityHigh },
]

const MAX_NAV = 8

export function CoverTab() {
  const query = useQuery({
    queryKey: ["site-settings"],
    queryFn: () => api.get<SiteSettingsRow>("/v1/admin/site"),
  })
  return (
    <QueryView query={query} skeleton={<Skeleton height="20rem" />}>
      {(data) => <CoverForm initial={data.cover} />}
    </QueryView>
  )
}

function CoverForm({ initial }: { initial: Cover }) {
  const client = useQueryClient()
  const [form, setForm] = useState<Cover>(initial)
  const dirty = JSON.stringify(form) !== JSON.stringify(initial)

  const set = <K extends keyof Cover>(key: K, value: Cover[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const save = useMutation({
    mutationFn: () => api.patch("/v1/admin/site", { cover: form }),
    onSuccess: () => {
      toast(copy.common.saved)
      client.invalidateQueries({ queryKey: ["site-settings"] })
    },
    onError: (error: Error) => toast(error.message, "error"),
  })

  const setNavItem = (index: number, value: string) =>
    setForm((current) => ({
      ...current,
      navItems: current.navItems.map((item, i) => (i === index ? value : item)),
    }))

  return (
    <Card>
      <CardHeader
        title={copy.cover.title}
        description={copy.cover.subtitle}
        actions={
          <Button variant="outline" size="sm" asChild>
            <a href={STOREFRONT_URL} target="_blank" rel="noreferrer">
              <ExternalLink />
              {copy.cover.preview}
            </a>
          </Button>
        }
      />
      <CardContent>
        <Field label={copy.cover.effect} hint={copy.cover.effectHint}>
          <Select
            options={EFFECT_OPTIONS}
            value={form.effect}
            onValueChange={(value) => set("effect", value as Cover["effect"])}
          />
        </Field>

        <Field label={copy.cover.density} hint={copy.cover.densityHint}>
          <Select
            options={DENSITY_OPTIONS}
            value={form.density}
            onValueChange={(value) => set("density", value as Cover["density"])}
          />
        </Field>

        <Switch
          label={copy.cover.showSubscribe}
          description={copy.cover.showSubscribeHint}
          checked={form.showSubscribe}
          onCheckedChange={(checked) => set("showSubscribe", checked)}
        />

        <Field label={copy.cover.navItems} hint={copy.cover.navItemsHint}>
          <ul className="cover-nav">
            {form.navItems.map((item, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the row IS the index — entries are free text and may repeat
              <li className="cover-nav__row" key={index}>
                <Input value={item} onChange={(e) => setNavItem(index, e.target.value)} />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={copy.cover.removeItem}
                  onClick={() =>
                    set(
                      "navItems",
                      form.navItems.filter((_, i) => i !== index),
                    )
                  }
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        </Field>

        <div className="inline">
          <Button
            variant="outline"
            size="sm"
            disabled={form.navItems.length >= MAX_NAV}
            onClick={() => set("navItems", [...form.navItems, ""])}
          >
            <Plus />
            {copy.cover.addItem}
          </Button>
          <Button
            disabled={!dirty || form.navItems.some((item) => !item.trim())}
            loading={save.isPending}
            onClick={() => save.mutate()}
          >
            <Save />
            {copy.common.save}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
