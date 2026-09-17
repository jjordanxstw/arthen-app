import type { ShippingProfile } from "@arthen/contracts"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Plus, Save, X } from "lucide-react"
import { useState } from "react"
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  Field,
  Input,
  QueryView,
  Skeleton,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { minorToBaht, parseBahtToMinor } from "@/lib/format"

/**
 * Shipping profile: free-over threshold and weight tiers.
 *
 * Empty tiers and no threshold is exactly the per-product flat rate the shop
 * launched with, so nothing changes until the owner changes something.
 */

interface SiteSettingsRow {
  shipping: ShippingProfile
}

interface TierForm {
  uptoGrams: string
  priceBaht: string
}

interface FormState {
  freeOverBaht: string
  tiers: TierForm[]
  overweightBaht: string
}

const toForm = (p: ShippingProfile): FormState => ({
  freeOverBaht: p.freeOverMinor === null ? "" : String(minorToBaht(p.freeOverMinor)),
  tiers: p.weightTiers.map((t) => ({
    uptoGrams: String(t.uptoGrams),
    priceBaht: String(minorToBaht(t.priceMinor)),
  })),
  overweightBaht: p.overweightMinor === null ? "" : String(minorToBaht(p.overweightMinor)),
})

const toProfile = (f: FormState): ShippingProfile => ({
  freeOverMinor: f.freeOverBaht ? parseBahtToMinor(f.freeOverBaht) : null,
  weightTiers: f.tiers
    .filter((t) => t.uptoGrams && t.priceBaht !== "")
    .map((t) => ({
      uptoGrams: Number(t.uptoGrams),
      priceMinor: parseBahtToMinor(t.priceBaht) ?? 0,
    }))
    .sort((a, b) => a.uptoGrams - b.uptoGrams),
  overweightMinor: f.overweightBaht ? parseBahtToMinor(f.overweightBaht) : null,
})

export function ShippingTab() {
  const query = useQuery({
    queryKey: ["site-settings"],
    queryFn: () => api.get<SiteSettingsRow>("/v1/admin/site"),
  })
  return (
    <QueryView query={query} skeleton={<Skeleton height="20rem" />}>
      {(data) => <ShippingForm initial={data.shipping} />}
    </QueryView>
  )
}

function ShippingForm({ initial }: { initial: ShippingProfile }) {
  const client = useQueryClient()
  const [form, setForm] = useState<FormState>(() => toForm(initial))
  const dirty = JSON.stringify(toProfile(form)) !== JSON.stringify(initial)

  const save = useMutation({
    mutationFn: () => api.patch("/v1/admin/site", { shipping: toProfile(form) }),
    onSuccess: () => {
      toast(copy.common.saved)
      client.invalidateQueries({ queryKey: ["site-settings"] })
    },
    onError: (error: Error) => toast(error.message, "error"),
  })

  const setTier = (i: number, patch: Partial<TierForm>) =>
    setForm((c) => ({ ...c, tiers: c.tiers.map((t, j) => (j === i ? { ...t, ...patch } : t)) }))

  return (
    <Card>
      <CardHeader title={copy.shipping.title} description={copy.shipping.subtitle} />
      <CardContent>
        <Field label={copy.shipping.freeOver} hint={copy.shipping.freeOverHint}>
          <Input
            type="number"
            min={0}
            value={form.freeOverBaht}
            onChange={(e) => setForm({ ...form, freeOverBaht: e.target.value })}
          />
        </Field>

        <Field label={copy.shipping.tiers} hint={copy.shipping.tiersHint}>
          <ul className="tier-rows">
            {form.tiers.map((tier, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: tiers are positional
              <li className="tier-row" key={i}>
                <Field label={copy.shipping.uptoGrams}>
                  <Input
                    type="number"
                    min={1}
                    value={tier.uptoGrams}
                    onChange={(e) => setTier(i, { uptoGrams: e.target.value })}
                  />
                </Field>
                <Field label={copy.shipping.tierPrice}>
                  <Input
                    type="number"
                    min={0}
                    value={tier.priceBaht}
                    onChange={(e) => setTier(i, { priceBaht: e.target.value })}
                  />
                </Field>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={copy.shipping.removeTier}
                  onClick={() => setForm({ ...form, tiers: form.tiers.filter((_, j) => j !== i) })}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        </Field>
        <div>
          <Button
            variant="outline"
            size="sm"
            disabled={form.tiers.length >= 10}
            onClick={() =>
              setForm({ ...form, tiers: [...form.tiers, { uptoGrams: "", priceBaht: "" }] })
            }
          >
            <Plus />
            {copy.shipping.addTier}
          </Button>
        </div>

        {form.tiers.length > 0 ? (
          <Field label={copy.shipping.overweight} hint={copy.shipping.overweightHint}>
            <Input
              type="number"
              min={0}
              value={form.overweightBaht}
              onChange={(e) => setForm({ ...form, overweightBaht: e.target.value })}
            />
          </Field>
        ) : null}

        <div>
          <Button disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>
            <Save />
            {copy.common.save}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
