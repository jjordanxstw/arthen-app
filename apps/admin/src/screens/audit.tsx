import { Skeleton } from "@arthen/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { LoadError, Pagination, ScreenHeader } from "@/components/shared"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { formatDateTime } from "@/lib/format"

interface AuditRow {
  id: string
  actorEmail: string
  action: string
  entityType: string
  entityId: string | null
  before: unknown
  after: unknown
  ip: string | null
  createdAt: string
}

export function AuditScreen() {
  const [page, setPage] = useState(1)
  const audit = useQuery({
    queryKey: ["audit", page],
    queryFn: () =>
      api.get<{ items: AuditRow[]; total: number; page: number; pageSize: number }>(
        `/v1/admin/audit?page=${page}&pageSize=25`,
      ),
  })

  return (
    <div className="adm-screen" data-hook="audit">
      <ScreenHeader title={copy.audit.title} />
      {audit.isPending ? (
        <Skeleton height="16rem" />
      ) : audit.isError ? (
        <LoadError retry={() => audit.refetch()} />
      ) : (
        <>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">{copy.audit.when}</th>
                  <th scope="col">{copy.audit.who}</th>
                  <th scope="col">{copy.audit.action}</th>
                  <th scope="col">{copy.audit.entity}</th>
                  <th scope="col">{copy.audit.diff}</th>
                </tr>
              </thead>
              <tbody>
                {audit.data.items.map((row) => (
                  <tr key={row.id}>
                    <td>{formatDateTime(row.createdAt)}</td>
                    <td>{row.actorEmail}</td>
                    <td className="adm-mono">{row.action}</td>
                    <td className="adm-muted">
                      {row.entityType}
                      {row.entityId ? ` ${row.entityId.slice(0, 8)}` : ""}
                    </td>
                    <td>
                      {row.before || row.after ? (
                        <details className="adm-diff">
                          <summary>{copy.audit.diff}</summary>
                          <div className="adm-diff-panes">
                            {row.before ? (
                              <pre className="adm-diff-before">
                                {JSON.stringify(row.before, null, 2)}
                              </pre>
                            ) : null}
                            {row.after ? (
                              <pre className="adm-diff-after">
                                {JSON.stringify(row.after, null, 2)}
                              </pre>
                            ) : null}
                          </div>
                        </details>
                      ) : (
                        copy.common.none
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={audit.data.page}
            pageSize={audit.data.pageSize}
            total={audit.data.total}
            onPage={setPage}
          />
        </>
      )}
    </div>
  )
}
