import type {
  AnalyticsCustomers,
  AnalyticsOperations,
  AnalyticsOverview,
  AnalyticsProducts,
} from "@arthen/contracts"
import { useQuery } from "@tanstack/react-query"
import { Banknote, Package, ShoppingBag, Users } from "lucide-react"
import { useState } from "react"
import {
  BarList,
  Card,
  CardContent,
  CardHeader,
  Delta,
  Funnel,
  PageHeader,
  QueryView,
  Select,
  type SelectOption,
  Skeleton,
  Sparkline,
  StatCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TimeChart,
} from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { price, priceMinor } from "@/lib/format"

/**
 * Analytics.
 *
 * Money and orders come from Postgres; visitors come from Cloudflare Web
 * Analytics. When the second is not configured the traffic panels say so and
 * every other figure still works — a missing visitor count must never take the
 * revenue chart down with it.
 */

const RANGE_OPTIONS: SelectOption[] = [
  { value: "today", label: copy.analytics.ranges.today },
  { value: "7d", label: copy.analytics.ranges["7d"] },
  { value: "30d", label: copy.analytics.ranges["30d"] },
  { value: "90d", label: copy.analytics.ranges["90d"] },
  { value: "12m", label: copy.analytics.ranges["12m"] },
  { value: "ytd", label: copy.analytics.ranges.ytd },
]

type TabKey = keyof typeof copy.analytics.tabs
const TAB_KEYS: TabKey[] = ["overview", "products", "customers", "operations"]

/** "17 Sep" — a chart axis has no room for a year. */
const shortDay = (iso: string): string =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date(`${iso}T00:00:00+07:00`))

export function AnalyticsScreen() {
  const [range, setRange] = useState("30d")

  return (
    <div className="screen" data-hook="analytics">
      <PageHeader
        title={copy.analytics.title}
        description={copy.analytics.subtitle}
        actions={
          <Select
            options={RANGE_OPTIONS}
            value={range}
            onValueChange={setRange}
            aria-label={copy.analytics.rangeLabel}
          />
        }
      />

      <Tabs defaultValue="overview">
        <TabsList aria-label={copy.analytics.title}>
          {TAB_KEYS.map((key) => (
            <TabsTrigger key={key} value={key}>
              {copy.analytics.tabs[key]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="settings-tab">
          <OverviewTab range={range} />
        </TabsContent>
        <TabsContent value="products" className="settings-tab">
          <ProductsTab range={range} />
        </TabsContent>
        <TabsContent value="customers" className="settings-tab">
          <CustomersTab range={range} />
        </TabsContent>
        <TabsContent value="operations" className="settings-tab">
          <OperationsTab range={range} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

const useAnalytics = <T,>(name: string, range: string) =>
  useQuery({
    queryKey: ["analytics", name, range],
    queryFn: () => api.get<T>(`/v1/admin/analytics/${name}?range=${range}`),
  })

function ChartSkeleton() {
  return (
    <div className="settings-tab" aria-busy="true">
      <div className="stats">
        {["a", "b", "c", "d"].map((k) => (
          <Skeleton key={k} height="7rem" />
        ))}
      </div>
      <Skeleton height="18rem" />
    </div>
  )
}

function OverviewTab({ range }: { range: string }) {
  const query = useAnalytics<AnalyticsOverview>("overview", range)

  return (
    <QueryView query={query} skeleton={<ChartSkeleton />}>
      {(data) => {
        const days = data.series.map((p) => shortDay(p.day))
        const previous = data.previous
        return (
          <>
            <div className="stats">
              <StatCard
                label={copy.analytics.revenue}
                value={price(data.totals.revenue)}
                icon={<Banknote />}
                meta={
                  <Delta
                    current={data.totals.revenue.amountMinor}
                    previous={previous?.revenue.amountMinor ?? null}
                  />
                }
              >
                <Sparkline values={data.series.map((p) => p.revenueMinor)} />
              </StatCard>
              <StatCard
                label={copy.analytics.orders}
                value={data.totals.orders}
                icon={<ShoppingBag />}
                meta={<Delta current={data.totals.orders} previous={previous?.orders ?? null} />}
              >
                <Sparkline values={data.series.map((p) => p.orders)} />
              </StatCard>
              <StatCard
                label={copy.analytics.aov}
                value={price(data.totals.averageOrderValue)}
                meta={
                  <Delta
                    current={data.totals.averageOrderValue.amountMinor}
                    previous={previous?.averageOrderValue.amountMinor ?? null}
                  />
                }
              />
              <StatCard
                label={copy.analytics.units}
                value={data.totals.units}
                icon={<Package />}
                meta={<Delta current={data.totals.units} previous={previous?.units ?? null} />}
              />
            </div>

            <Card>
              <CardHeader
                title={copy.analytics.revenueOverTime}
                description={copy.analytics.revenueOverTimeHint}
              />
              <CardContent>
                <TimeChart
                  area
                  labels={days}
                  caption={copy.analytics.revenueOverTime}
                  format={(v) => priceMinor(v)}
                  series={[
                    {
                      label: copy.analytics.thisPeriod,
                      values: data.series.map((p) => p.revenueMinor),
                    },
                  ]}
                />
              </CardContent>
            </Card>

            {/* Orders gets its own chart rather than a second axis on the one
                above: two scales on one plot make any pair of lines look
                related. */}
            <Card>
              <CardHeader title={copy.analytics.ordersOverTime} />
              <CardContent>
                <TimeChart
                  labels={days}
                  caption={copy.analytics.ordersOverTime}
                  format={(v) => String(v)}
                  series={[
                    { label: copy.analytics.thisPeriod, values: data.series.map((p) => p.orders) },
                  ]}
                />
              </CardContent>
            </Card>

            <div className="dashboard-grid">
              <Card>
                <CardHeader title={copy.analytics.funnel} description={copy.analytics.funnelHint} />
                <CardContent>
                  <Funnel
                    emptyMessage={copy.common.emptyTable}
                    stages={buildFunnel(data.statuses)}
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader
                  title={copy.analytics.traffic}
                  description={
                    data.traffic ? copy.analytics.trafficHint : copy.analytics.trafficOff
                  }
                />
                <CardContent>
                  {data.traffic ? (
                    <>
                      <div className="stats stats--tight">
                        <StatCard
                          label={copy.analytics.visitors}
                          value={data.traffic.visitors}
                          icon={<Users />}
                        />
                        <StatCard
                          label={copy.analytics.conversion}
                          value={
                            data.conversionRate === null
                              ? copy.common.none
                              : `${(data.conversionRate * 100).toFixed(2)}%`
                          }
                        />
                      </div>
                      <BarList
                        emptyMessage={copy.common.emptyTable}
                        rows={data.traffic.topPages.map((p) => ({
                          label: p.path,
                          value: p.views,
                        }))}
                      />
                    </>
                  ) : (
                    <p className="muted">{copy.analytics.trafficSetup}</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )
      }}
    </QueryView>
  )
}

/**
 * The order lifecycle, widest first.
 *
 * Built from status counts rather than events: an order in `shipped` has
 * already been through `confirmed`, so each stage counts everything at or past
 * it. That is what makes the drop between stages mean something.
 */
function buildFunnel(statuses: AnalyticsOverview["statuses"]) {
  const count = (names: string[]) =>
    statuses.filter((s) => names.includes(s.status)).reduce((sum, s) => sum + s.count, 0)
  const paid = ["confirmed", "in_production", "packing", "shipped", "delivered"]
  return [
    {
      label: copy.analytics.stages.placed,
      count: count([...paid, "pending_payment", "payment_submitted", "expired", "cancelled"]),
    },
    { label: copy.analytics.stages.paid, count: count([...paid, "payment_submitted"]) },
    { label: copy.analytics.stages.confirmed, count: count(paid) },
    { label: copy.analytics.stages.shipped, count: count(["shipped", "delivered"]) },
    { label: copy.analytics.stages.delivered, count: count(["delivered"]) },
  ]
}

function ProductsTab({ range }: { range: string }) {
  const query = useAnalytics<AnalyticsProducts>("products", range)
  return (
    <QueryView query={query} skeleton={<ChartSkeleton />}>
      {(data) => (
        <>
          <Card>
            <CardHeader
              title={copy.analytics.topProducts}
              description={copy.analytics.topProductsHint}
            />
            <CardContent>
              <BarList
                emptyMessage={copy.analytics.noSales}
                rows={data.top.map((row) => ({
                  label: `${row.productName} · ${row.size}`,
                  meta: row.sku,
                  value: row.units,
                  display: `${row.units} · ${price(row.revenue)}`,
                }))}
              />
            </CardContent>
          </Card>

          <div className="dashboard-grid">
            <Card>
              <CardHeader title={copy.analytics.sizeMix} description={copy.analytics.sizeMixHint} />
              <CardContent>
                <BarList
                  emptyMessage={copy.analytics.noSales}
                  rows={data.sizeMix.map((row) => ({ label: row.size, value: row.units }))}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader
                title={copy.analytics.sellThrough}
                description={copy.analytics.sellThroughHint}
              />
              <CardContent>
                <BarList
                  emptyMessage={copy.common.emptyTable}
                  max={1}
                  rows={data.inventory.map((row) => ({
                    label: `${row.productName} · ${row.size}`,
                    meta:
                      row.quota === null ? copy.analytics.noQuota : `${row.claimed}/${row.quota}`,
                    value: row.sellThrough ?? 0,
                    display:
                      row.sellThrough === null
                        ? copy.common.none
                        : `${Math.round(row.sellThrough * 100)}%`,
                    // Amber near the cap, red at it — a size about to sell out
                    // is the one thing on this screen that needs a decision.
                    tone:
                      row.sellThrough === null
                        ? "ink"
                        : row.sellThrough >= 1
                          ? "danger"
                          : row.sellThrough >= 0.8
                            ? "warn"
                            : "ink",
                  }))}
                />
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </QueryView>
  )
}

function CustomersTab({ range }: { range: string }) {
  const query = useAnalytics<AnalyticsCustomers>("customers", range)
  return (
    <QueryView query={query} skeleton={<ChartSkeleton />}>
      {(data) => (
        <>
          <div className="stats">
            <StatCard label={copy.analytics.customers} value={data.total} icon={<Users />} />
            <StatCard label={copy.analytics.newCustomers} value={data.newInRange} />
            <StatCard
              label={copy.analytics.repeatRate}
              value={`${Math.round(data.repeatRate * 100)}%`}
              meta={
                <span className="muted">{copy.analytics.repeatOf(data.repeat, data.total)}</span>
              }
            />
            <StatCard label={copy.analytics.ltv} value={price(data.lifetimeValue)} />
          </div>

          <Card>
            <CardHeader
              title={copy.analytics.provinces}
              description={copy.analytics.provincesHint}
            />
            <CardContent>
              <BarList
                emptyMessage={copy.analytics.noSales}
                rows={data.provinces.map((row) => ({
                  label: row.province,
                  value: row.orders,
                  display: `${row.orders} · ${price(row.revenue)}`,
                }))}
              />
            </CardContent>
          </Card>
        </>
      )}
    </QueryView>
  )
}

function OperationsTab({ range }: { range: string }) {
  const query = useAnalytics<AnalyticsOperations>("operations", range)
  const hours = (v: number | null) =>
    v === null
      ? copy.common.none
      : `${v < 1 ? Math.round(v * 60) : Math.round(v * 10) / 10}${v < 1 ? "m" : "h"}`

  return (
    <QueryView query={query} skeleton={<ChartSkeleton />}>
      {(data) => (
        <>
          <div className="stats">
            <StatCard
              label={copy.analytics.proofReviewP50}
              value={hours(data.proofReviewHours.p50)}
              meta={
                <span className="muted">
                  {copy.analytics.p90(hours(data.proofReviewHours.p90))}
                </span>
              }
            />
            <StatCard
              label={copy.analytics.shipTimeP50}
              value={hours(data.confirmToShipHours.p50)}
              meta={
                <span className="muted">
                  {copy.analytics.p90(hours(data.confirmToShipHours.p90))}
                </span>
              }
            />
          </div>

          <Card>
            <CardHeader
              title={copy.analytics.paymentMix}
              description={copy.analytics.paymentMixHint}
            />
            <CardContent>
              <BarList
                emptyMessage={copy.analytics.noSales}
                rows={data.paymentMix.map((row) => ({
                  label: row.method,
                  value: row.count,
                  display: `${row.count} · ${price(row.amount)}`,
                }))}
              />
            </CardContent>
          </Card>
        </>
      )}
    </QueryView>
  )
}
