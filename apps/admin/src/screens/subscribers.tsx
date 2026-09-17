import type { SubscriberRow, SubscriberStats } from "@arthen/contracts"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Download, MailMinus, MailPlus, Trash, Users } from "lucide-react"
import { useState } from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  DataTable,
  DropdownMenuItem,
  EmptyState,
  Field,
  Input,
  MeterRow,
  PageHeader,
  Pagination,
  QueryView,
  RowActions,
  Select,
  type SelectOption,
  Skeleton,
  StatCard,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { api, downloadCsv } from "@/lib/api"
import { formatDate } from "@/lib/format"

interface SubscribersResponse {
  items: SubscriberRow[]
  total: number
  stats: SubscriberStats
  page: number
  pageSize: number
}

/** "all" rather than "" — a Select option with an empty value breaks Radix. */
const STATUS_OPTIONS: SelectOption[] = [
  { value: "all", label: copy.subscribers.allStatuses },
  { value: "subscribed", label: copy.subscribers.subscribed },
  { value: "unsubscribed", label: copy.subscribers.unsubscribed },
]

const PAGE_SIZE = 25

export function SubscribersScreen() {
  const client = useQueryClient()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState("all")
  const [search, setSearch] = useState("")
  const q = useDebouncedValue(search, 250)

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
  if (status !== "all") params.set("status", status)
  if (q) params.set("q", q)

  const query = useQuery({
    queryKey: ["subscribers", page, status, q],
    queryFn: () => api.get<SubscribersResponse>(`/v1/admin/subscribers?${params}`),
  })

  const invalidate = () => client.invalidateQueries({ queryKey: ["subscribers"] })

  const setStatusOf = useMutation({
    mutationFn: ({ id, next }: { id: string; next: "subscribed" | "unsubscribed" }) =>
      api.patch(`/v1/admin/subscribers/${id}`, { status: next }),
    onSuccess: invalidate,
    onError: (error: Error) => toast(error.message, "error"),
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/v1/admin/subscribers/${id}`),
    onSuccess: invalidate,
    onError: (error: Error) => toast(error.message, "error"),
  })

  const columns: ColumnDef<SubscriberRow, unknown>[] = [
    { id: "email", header: copy.subscribers.email, accessorKey: "email" },
    {
      id: "status",
      header: copy.subscribers.status,
      cell: ({ row }) => (
        <Badge tone={row.original.status === "subscribed" ? "success" : "neutral"}>
          {row.original.status === "subscribed"
            ? copy.subscribers.subscribed
            : copy.subscribers.unsubscribed}
        </Badge>
      ),
    },
    {
      id: "source",
      header: copy.subscribers.source,
      cell: ({ row }) => row.original.source ?? copy.subscribers.direct,
    },
    {
      id: "joined",
      header: copy.subscribers.joined,
      cell: ({ row }) => formatDate(row.original.createdAt),
      meta: { numeric: true },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => {
        const subscribed = row.original.status === "subscribed"
        return (
          <RowActions label={`${copy.common.moreActions}: ${row.original.email}`}>
            <DropdownMenuItem
              icon={subscribed ? <MailMinus /> : <MailPlus />}
              onSelect={() =>
                setStatusOf.mutate({
                  id: row.original.id,
                  next: subscribed ? "unsubscribed" : "subscribed",
                })
              }
            >
              {subscribed ? copy.subscribers.unsubscribeAction : copy.subscribers.resubscribeAction}
            </DropdownMenuItem>
            <DropdownMenuItem
              icon={<Trash />}
              tone="danger"
              onSelect={() => remove.mutate(row.original.id)}
            >
              {copy.subscribers.deleteAction}
            </DropdownMenuItem>
          </RowActions>
        )
      },
      meta: { className: "shrink" },
    },
  ]

  return (
    <div className="screen" data-hook="subscribers">
      <PageHeader
        title={copy.subscribers.title}
        description={copy.subscribers.subtitle}
        actions={
          <Button
            variant="outline"
            onClick={() => downloadCsv("/v1/admin/subscribers/export.csv", "subscribers.csv")}
          >
            <Download />
            {copy.common.exportCsv}
          </Button>
        }
      />

      <QueryView query={query} skeleton={<SubscribersSkeleton />}>
        {(data) => (
          <>
            <div className="subscribers-top">
              <StatCard label={copy.subscribers.total} value={data.stats.total} icon={<Users />} />
              <StatCard label={copy.subscribers.active} value={data.stats.subscribed} />
              <Card aria-label={copy.subscribers.bySource}>
                <CardHeader title={copy.subscribers.bySource} />
                <CardContent>
                  <SourceMeters rows={data.stats.bySource} />
                </CardContent>
              </Card>
            </div>

            <div className="filters">
              <Field label={copy.subscribers.status}>
                <Select
                  options={STATUS_OPTIONS}
                  value={status}
                  onValueChange={(value) => {
                    setStatus(value)
                    setPage(1)
                  }}
                />
              </Field>
              <Field label={copy.common.search}>
                <Input
                  value={search}
                  placeholder={copy.subscribers.searchPlaceholder}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                />
              </Field>
            </div>

            {data.total === 0 && !q && status === "all" ? (
              <EmptyState
                icon={<Users />}
                title={copy.subscribers.empty}
                description={copy.subscribers.emptyHint}
              />
            ) : (
              <>
                <DataTable
                  columns={columns}
                  data={data.items}
                  getRowId={(row) => row.id}
                  emptyMessage={copy.subscribers.noMatches}
                />
                <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={setPage} />
              </>
            )}
          </>
        )}
      </QueryView>
    </div>
  )
}

/* Single-hue magnitude meters, the same as the dashboard: identity comes from
   the row label, the value is written beside the bar — no legend, no hues. */
function SourceMeters({ rows }: { rows: SubscriberStats["bySource"] }) {
  if (rows.length === 0) return <p className="muted">{copy.common.emptyTable}</p>
  const max = Math.max(...rows.map((r) => r.count), 1)
  return (
    <div className="meters">
      {rows.map((row) => (
        <MeterRow
          key={row.source}
          label={row.source}
          value={row.count}
          max={max}
          display={row.count}
        />
      ))}
    </div>
  )
}

function SubscribersSkeleton() {
  return (
    <div className="screen" aria-busy="true">
      <div className="subscribers-top">
        <Skeleton height="6.5rem" />
        <Skeleton height="6.5rem" />
        <Skeleton height="6.5rem" />
      </div>
      <Skeleton height="24rem" />
    </div>
  )
}
