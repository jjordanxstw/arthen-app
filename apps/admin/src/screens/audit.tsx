import { useQuery } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Eye } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import {
  Button,
  DataTable,
  Dialog,
  DialogContent,
  PageHeader,
  Pagination,
  QueryView,
  TableSkeleton,
} from "@/components/ui"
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

interface AuditList {
  items: AuditRow[]
  total: number
  page: number
  pageSize: number
}

const hasDiff = (row: AuditRow): boolean => Boolean(row.before || row.after)

const makeColumns = (onView: (row: AuditRow) => void): ColumnDef<AuditRow, unknown>[] => [
  {
    id: "createdAt",
    header: copy.audit.when,
    cell: ({ row }) => <span className="muted">{formatDateTime(row.original.createdAt)}</span>,
    meta: { className: "shrink" },
  },
  { id: "actorEmail", header: copy.audit.who, accessorKey: "actorEmail" },
  {
    id: "action",
    header: copy.audit.action,
    cell: ({ row }) => <span className="mono">{row.original.action}</span>,
  },
  {
    id: "entity",
    header: copy.audit.entity,
    cell: ({ row }) => (
      <span className="muted">
        {row.original.entityType}
        {row.original.entityId ? ` ${row.original.entityId.slice(0, 8)}` : ""}
      </span>
    ),
  },
  {
    id: "diff",
    header: copy.audit.diff,
    cell: ({ row }) =>
      hasDiff(row.original) ? (
        <Button size="sm" variant="outline" onClick={() => onView(row.original)}>
          <Eye />
          {copy.audit.viewDiff}
        </Button>
      ) : (
        <span className="muted">{copy.common.none}</span>
      ),
    meta: { className: "shrink" },
  },
]

export function AuditScreen() {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<AuditRow | null>(null)
  const columns = useMemo(() => makeColumns(setSelected), [])
  const audit = useQuery({
    queryKey: ["audit", page],
    queryFn: () => api.get<AuditList>(`/v1/admin/audit?page=${page}&pageSize=25`),
  })

  return (
    <div className="screen" data-hook="audit">
      <PageHeader title={copy.audit.title} description={copy.audit.subtitle} />
      <QueryView query={audit} skeleton={<TableSkeleton rows={10} columns={5} />}>
        {(data) => (
          <>
            <DataTable
              columns={columns}
              data={data.items}
              getRowId={(row) => row.id}
              emptyMessage={copy.common.emptyTable}
            />
            <Pagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onPage={setPage}
            />
          </>
        )}
      </QueryView>
      <DiffDialog row={selected} onClose={() => setSelected(null)} />
    </div>
  )
}

function DiffDialog({ row, onClose }: { row: AuditRow | null; onClose: () => void }) {
  // Keep the last row mounted while the dialog animates out.
  const [shown, setShown] = useState(row)
  useEffect(() => {
    if (row) setShown(row)
  }, [row])

  return (
    <Dialog
      open={row !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      {shown ? (
        <DialogContent
          size="xl"
          title={`${shown.action} · ${shown.entityType}`}
          description={`${shown.actorEmail} · ${formatDateTime(shown.createdAt)}`}
        >
          <div className="diff">
            {shown.before ? (
              <div className="diff__pane diff__before">
                <span className="diff__label">{copy.audit.before}</span>
                <pre>{JSON.stringify(shown.before, null, 2)}</pre>
              </div>
            ) : null}
            {shown.after ? (
              <div className="diff__pane diff__after">
                <span className="diff__label">{copy.audit.after}</span>
                <pre>{JSON.stringify(shown.after, null, 2)}</pre>
              </div>
            ) : null}
          </div>
        </DialogContent>
      ) : null}
    </Dialog>
  )
}
