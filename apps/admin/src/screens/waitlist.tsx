import { useQuery } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Download, Users } from "lucide-react"
import { useState } from "react"
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  DataTable,
  MeterRow,
  PageHeader,
  Pagination,
  QueryView,
  Skeleton,
  StatCard,
  TableSkeleton,
} from "@/components/ui"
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

const Muted = ({ value }: { value: string | null }) => (
  <span className="muted">{value ?? copy.common.none}</span>
)

const COLUMNS: ColumnDef<WaitlistRow, unknown>[] = [
  { id: "email", header: copy.waitlist.email, accessorKey: "email" },
  {
    id: "size",
    header: copy.waitlist.size,
    accessorFn: (row) => row.interestedSize ?? "",
    cell: ({ row }) => row.original.interestedSize ?? <Muted value={null} />,
  },
  {
    id: "fit",
    header: copy.waitlist.fit,
    accessorFn: (row) => row.heightCm ?? 0,
    cell: ({ row }) => (
      <span className="muted num">
        {row.original.heightCm ?? copy.common.none} cm / {row.original.weightKg ?? copy.common.none}{" "}
        kg
      </span>
    ),
  },
  {
    id: "lineId",
    header: copy.waitlist.line,
    accessorFn: (row) => row.lineId ?? "",
    cell: ({ row }) => <Muted value={row.original.lineId} />,
  },
  {
    id: "source",
    header: copy.waitlist.source,
    accessorFn: (row) => row.source ?? "",
    cell: ({ row }) => <Muted value={row.original.source} />,
  },
  {
    id: "createdAt",
    header: copy.waitlist.joined,
    accessorKey: "createdAt",
    cell: ({ row }) => <span className="muted">{formatDateTime(row.original.createdAt)}</span>,
    meta: { className: "shrink" },
  },
]

export function WaitlistScreen() {
  const [page, setPage] = useState(1)
  const waitlist = useQuery({
    queryKey: ["waitlist", page],
    queryFn: () => api.get<WaitlistResponse>(`/v1/admin/waitlist?page=${page}&pageSize=25`),
  })

  return (
    <div className="screen" data-hook="waitlist">
      <PageHeader
        title={copy.waitlist.title}
        description={copy.waitlist.subtitle}
        actions={
          <Button
            variant="secondary"
            onClick={() => downloadCsv("/v1/admin/waitlist/export.csv", "waitlist.csv")}
          >
            <Download />
            {copy.common.exportCsv}
          </Button>
        }
      />

      <QueryView query={waitlist} skeleton={<WaitlistSkeleton />}>
        {(data) => (
          <>
            <div className="waitlist-top">
              <StatCard label={copy.waitlist.total} value={data.total} icon={<Users />} />
              <Card aria-label={copy.waitlist.distribution}>
                <CardHeader title={copy.waitlist.distribution} />
                <CardContent>
                  <SizeMeters rows={data.distribution} />
                </CardContent>
              </Card>
            </div>

            <DataTable
              columns={COLUMNS}
              data={data.items}
              getRowId={(row) => row.id}
              sortable
              emptyMessage={copy.waitlist.empty}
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
    </div>
  )
}

/* Single-hue magnitude meters: identity from the row label, value beside the bar. */
function SizeMeters({ rows }: { rows: WaitlistResponse["distribution"] }) {
  if (rows.length === 0) return <p className="muted">{copy.common.emptyTable}</p>
  const max = Math.max(...rows.map((bucket) => bucket.count), 1)
  return (
    <div className="meters">
      {rows.map((bucket) => (
        <MeterRow
          key={bucket.size ?? "none"}
          label={bucket.size ?? copy.common.none}
          value={bucket.count}
          max={max}
          display={bucket.count}
        />
      ))}
    </div>
  )
}

function WaitlistSkeleton() {
  return (
    <div className="screen" aria-busy="true">
      <div className="waitlist-top">
        <Skeleton height="6.5rem" />
        <Skeleton height="12rem" />
      </div>
      <TableSkeleton rows={8} columns={6} />
    </div>
  )
}
