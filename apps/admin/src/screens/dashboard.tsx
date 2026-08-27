import type { AdminStats } from "@arthen/contracts"
import { Skeleton } from "@arthen/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LoadError, ScreenHeader } from "@/components/shared"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { formatDateTime, price } from "@/lib/format"

export function DashboardScreen() {
  const stats = useQuery({
    queryKey: ["stats"],
    queryFn: () => api.get<AdminStats>("/v1/admin/stats"),
    refetchInterval: 60_000,
  })

  if (stats.isPending) {
    return (
      <div className="adm-screen" aria-busy="true">
        <ScreenHeader title={copy.dashboard.title} />
        <div className="adm-tiles">
          {["a", "b", "c"].map((k) => (
            <Skeleton key={k} height="6rem" />
          ))}
        </div>
        <Skeleton height="14rem" />
      </div>
    )
  }
  if (stats.isError) {
    return (
      <div className="adm-screen">
        <ScreenHeader title={copy.dashboard.title} />
        <LoadError retry={() => stats.refetch()} />
      </div>
    )
  }

  const data = stats.data
  const moqPercent =
    data.moq.minQuantity && data.moq.minQuantity > 0
      ? Math.min(100, Math.round((data.moq.totalClaimed / data.moq.minQuantity) * 100))
      : null

  return (
    <div className="adm-screen" data-hook="dashboard">
      <ScreenHeader title={copy.dashboard.title} />

      <div className="adm-tiles">
        <div className="adm-tile">
          <p className="adm-tile-label">{copy.dashboard.todayOrders}</p>
          <p className="adm-tile-value">{data.todayOrders}</p>
        </div>
        <div className="adm-tile">
          <p className="adm-tile-label">{copy.dashboard.revenue}</p>
          <p className="adm-tile-value">{price(data.revenueThisDrop)}</p>
        </div>
        <div className="adm-tile" data-alert={data.proofsPending > 0 || undefined}>
          <p className="adm-tile-label">{copy.dashboard.proofsPending}</p>
          <p className="adm-tile-value">{data.proofsPending}</p>
          {data.proofsPending > 0 ? (
            <Link
              to="/orders"
              search={{ page: 1, status: "payment_submitted" }}
              className="adm-tile-link"
            >
              {copy.dashboard.reviewNow} →
            </Link>
          ) : null}
        </div>
      </div>

      <section className="adm-panel" aria-label={copy.dashboard.claimedPerSize}>
        <h2 className="adm-panel-title">{copy.dashboard.claimedPerSize}</h2>
        {moqPercent !== null && data.moq.minQuantity ? (
          <div className="adm-moq">
            <div className="adm-moq-head">
              <span>{copy.dashboard.moqProgress(data.moq.totalClaimed, data.moq.minQuantity)}</span>
              <span className="adm-moq-pct">{moqPercent}%</span>
            </div>
            <div
              className="adm-meter"
              role="progressbar"
              aria-valuenow={data.moq.totalClaimed}
              aria-valuemin={0}
              aria-valuemax={data.moq.minQuantity}
            >
              <span className="adm-meter-fill" style={{ width: `${moqPercent}%` }} />
            </div>
          </div>
        ) : (
          <p className="adm-muted">{copy.dashboard.noMoq}</p>
        )}

        {/* Single-hue magnitude meters: identity comes from the row label,
            value is direct-labeled — no legend, no per-size hues. */}
        <table className="adm-size-meters">
          <tbody>
            {data.claimedPerSize.map((row) => {
              const max = row.quota ?? Math.max(row.claimed, 1)
              const percent = Math.min(100, Math.round((row.claimed / Math.max(max, 1)) * 100))
              return (
                <tr key={`${row.productName}-${row.size}`}>
                  <th scope="row" className="adm-size-meters-label">
                    {row.size}
                  </th>
                  <td className="adm-size-meters-bar">
                    <div className="adm-meter">
                      <span className="adm-meter-fill" style={{ width: `${percent}%` }} />
                    </div>
                  </td>
                  <td className="adm-size-meters-value">
                    {row.claimed}
                    {row.quota !== null ? ` / ${row.quota}` : ""}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      <section className="adm-panel" aria-label={copy.dashboard.recent}>
        <h2 className="adm-panel-title">{copy.dashboard.recent}</h2>
        <ul className="adm-activity">
          {data.recentActivity.map((entry) => (
            <li key={`${entry.at}-${entry.label}`}>
              <span className="adm-activity-time">{formatDateTime(entry.at)}</span>
              <span>{entry.label}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
