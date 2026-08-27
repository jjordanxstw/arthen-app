import { Button, Skeleton } from "@arthen/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { LoadError, Pagination, ScreenHeader } from "@/components/shared"
import { copy } from "@/copy"
import { api, downloadCsv } from "@/lib/api"
import { formatDateTime } from "@/lib/format"

interface WaitlistRow {
  id: string
  email: string
  lineId: string | null
  interestedSize: string | null
  heightCm: number | null
  weightKg: number | null
  source: string | null
  createdAt: string
}

interface WaitlistResponse {
  items: WaitlistRow[]
  total: number
  page: number
  pageSize: number
  distribution: { size: string | null; count: number }[]
}

export function WaitlistScreen() {
  const [page, setPage] = useState(1)
  const waitlist = useQuery({
    queryKey: ["waitlist", page],
    queryFn: () => api.get<WaitlistResponse>(`/v1/admin/waitlist?page=${page}&pageSize=25`),
  })

  return (
    <div className="adm-screen" data-hook="waitlist">
      <ScreenHeader title={copy.waitlist.title}>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => downloadCsv("/v1/admin/waitlist/export.csv", "waitlist.csv")}
        >
          {copy.common.exportCsv}
        </Button>
      </ScreenHeader>

      {waitlist.isPending ? (
        <Skeleton height="16rem" />
      ) : waitlist.isError ? (
        <LoadError retry={() => waitlist.refetch()} />
      ) : (
        <>
          <section className="adm-panel" aria-label={copy.waitlist.distribution}>
            <h2 className="adm-panel-title">{copy.waitlist.distribution}</h2>
            {/* Single-hue magnitude bars; identity from row labels, values direct-labeled. */}
            <table className="adm-size-meters">
              <tbody>
                {waitlist.data.distribution.map((bucket) => {
                  const max = Math.max(...waitlist.data.distribution.map((b) => b.count), 1)
                  const percent = Math.round((bucket.count / max) * 100)
                  return (
                    <tr key={bucket.size ?? "none"}>
                      <th scope="row" className="adm-size-meters-label">
                        {bucket.size ?? copy.common.none}
                      </th>
                      <td className="adm-size-meters-bar">
                        <div className="adm-meter">
                          <span className="adm-meter-fill" style={{ width: `${percent}%` }} />
                        </div>
                      </td>
                      <td className="adm-size-meters-value">{bucket.count}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>

          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">{copy.waitlist.email}</th>
                  <th scope="col">{copy.waitlist.size}</th>
                  <th scope="col">{copy.waitlist.fit}</th>
                  <th scope="col">LINE</th>
                  <th scope="col">{copy.waitlist.source}</th>
                  <th scope="col">{copy.waitlist.joined}</th>
                </tr>
              </thead>
              <tbody>
                {waitlist.data.items.map((row) => (
                  <tr key={row.id}>
                    <td>{row.email}</td>
                    <td>{row.interestedSize ?? copy.common.none}</td>
                    <td className="adm-muted">
                      {row.heightCm ?? "—"} cm / {row.weightKg ?? "—"} kg
                    </td>
                    <td className="adm-muted">{row.lineId ?? copy.common.none}</td>
                    <td className="adm-muted">{row.source ?? copy.common.none}</td>
                    <td>{formatDateTime(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={waitlist.data.page}
            pageSize={waitlist.data.pageSize}
            total={waitlist.data.total}
            onPage={setPage}
          />
        </>
      )}
    </div>
  )
}
