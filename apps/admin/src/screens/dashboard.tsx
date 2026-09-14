import type { AdminStats } from "@arthen/contracts"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ArrowRight, CircleCheck, Receipt, ShoppingBag, Wallet } from "lucide-react"
import {
  Card,
  CardContent,
  CardHeader,
  cn,
  MeterRow,
  PageHeader,
  Progress,
  QueryView,
  Skeleton,
  StatCard,
} from "@/components/ui"
import { copy } from "@/copy"
import { formatDateTime, price } from "@/lib/format"
import { statsQuery } from "@/queries"

export function DashboardScreen() {
  const stats = useQuery(statsQuery)

  return (
    <div className="screen" data-hook="dashboard">
      <PageHeader title={copy.dashboard.title} description={copy.dashboard.subtitle} />
      <QueryView query={stats} skeleton={<DashboardSkeleton />}>
        {(data) => (
          <>
            <div className="stats">
              <StatCard
                label={copy.dashboard.todayOrders}
                value={data.todayOrders}
                icon={<ShoppingBag />}
              />
              <StatCard
                label={copy.dashboard.revenue}
                value={price(data.revenueThisDrop)}
                icon={<Wallet />}
              />
              <StatCard
                label={copy.dashboard.proofsPending}
                value={data.proofsPending}
                icon={<Receipt />}
                tone={data.proofsPending > 0 ? "warn" : "neutral"}
                action={
                  data.proofsPending > 0 ? (
                    <Link to="/orders" search={{ page: 1, status: "payment_submitted" }}>
                      {copy.dashboard.reviewNow}
                      <ArrowRight />
                    </Link>
                  ) : (
                    <span className="inline muted">
                      <CircleCheck />
                      {copy.dashboard.allClear}
                    </span>
                  )
                }
              />
            </div>

            <div className="dashboard-grid">
              <Card aria-label={copy.dashboard.claimedPerSize}>
                <CardHeader
                  title={copy.dashboard.claimedPerSize}
                  description={copy.dashboard.claimedPerSizeHint}
                />
                <CardContent>
                  <MoqProgress moq={data.moq} />
                  <SizeMeters rows={data.claimedPerSize} />
                </CardContent>
              </Card>

              <Card aria-label={copy.dashboard.recent}>
                <CardHeader title={copy.dashboard.recent} description={copy.dashboard.recentHint} />
                <CardContent>
                  {data.recentActivity.length === 0 ? (
                    <p className="muted">{copy.dashboard.noActivity}</p>
                  ) : (
                    <ol className="timeline">
                      {data.recentActivity.map((entry) => (
                        <li className="timeline__item" key={`${entry.at}-${entry.label}`}>
                          <span className="timeline__time">{formatDateTime(entry.at)}</span>
                          <span className="timeline__label">{entry.label}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </QueryView>
    </div>
  )
}

function MoqProgress({ moq }: { moq: AdminStats["moq"] }) {
  if (!moq.minQuantity || moq.minQuantity <= 0) {
    return <p className="muted">{copy.dashboard.noMoq}</p>
  }
  const percent = Math.min(100, Math.round((moq.totalClaimed / moq.minQuantity) * 100))
  return (
    <div className="stack">
      <div className="split">
        <span>{copy.dashboard.moqProgress(moq.totalClaimed, moq.minQuantity)}</span>
        <span className="num muted">{percent}%</span>
      </div>
      <Progress
        value={moq.totalClaimed}
        max={moq.minQuantity}
        label={copy.dashboard.moqTitle}
        tone={percent >= 100 ? "success" : "ink"}
      />
    </div>
  )
}

/* Single-hue magnitude meters: identity comes from the row label, the value
   is written beside the bar — no legend, no per-size hues. */
function SizeMeters({ rows }: { rows: AdminStats["claimedPerSize"] }) {
  if (rows.length === 0) return <p className="muted">{copy.common.emptyTable}</p>
  const multiProduct = new Set(rows.map((row) => row.productName)).size > 1
  return (
    <div className={cn("meters", rows.length > 12 && "meters--scroll")}>
      {rows.map((row, index) => (
        <MeterRow
          // biome-ignore lint/suspicious/noArrayIndexKey: stats rows carry no id and product names can repeat
          key={`${row.productName}-${row.size}-${index}`}
          label={multiProduct ? `${row.productName} · ${row.size}` : row.size}
          value={row.claimed}
          max={row.quota ?? Math.max(row.claimed, 1)}
          display={row.quota !== null ? `${row.claimed} / ${row.quota}` : row.claimed}
          tone={row.quota !== null && row.claimed >= row.quota ? "warn" : "ink"}
        />
      ))}
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="screen" aria-busy="true">
      <div className="stats">
        {["a", "b", "c"].map((key) => (
          <Skeleton key={key} height="6.5rem" />
        ))}
      </div>
      <div className="dashboard-grid">
        <Skeleton height="18rem" />
        <Skeleton height="18rem" />
      </div>
    </div>
  )
}
