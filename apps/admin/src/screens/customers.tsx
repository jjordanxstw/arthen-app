import type { CustomerDetail, CustomerRowView } from "@arthen/contracts"
import { useQuery } from "@tanstack/react-query"
import { Link, useParams } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { Download, Users } from "lucide-react"
import { useState } from "react"
import {
  Badge,
  BarList,
  Button,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  DataTable,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Pagination,
  QueryView,
  Select,
  type SelectOption,
  Skeleton,
  StatCard,
} from "@/components/ui"
import { copy } from "@/copy"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { api, downloadCsv } from "@/lib/api"
import { formatDate, price } from "@/lib/format"

/**
 * Customers.
 *
 * Built from orders — there is no customers table, because checkout is
 * guest-only and the email is already the identity everywhere else. The list
 * shows people who have actually paid; the detail view includes their lapsed
 * and unpaid orders too, since those are usually what they write in about.
 */

interface CustomersResponse {
  items: CustomerRowView[]
  total: number
  page: number
  pageSize: number
}

const SORT_OPTIONS: SelectOption[] = [
  { value: "recent", label: copy.customers.sortRecent },
  { value: "spend", label: copy.customers.sortSpend },
  { value: "orders", label: copy.customers.sortOrders },
]

const PAGE_SIZE = 25

export function CustomersScreen() {
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState("recent")
  const [repeatOnly, setRepeatOnly] = useState(false)
  const [search, setSearch] = useState("")
  const q = useDebouncedValue(search, 250)

  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(PAGE_SIZE),
    sort,
  })
  if (repeatOnly) params.set("repeatOnly", "true")
  if (q) params.set("q", q)

  const query = useQuery({
    queryKey: ["customers", page, sort, repeatOnly, q],
    queryFn: () => api.get<CustomersResponse>(`/v1/admin/customers?${params}`),
  })

  const columns: ColumnDef<CustomerRowView, unknown>[] = [
    {
      id: "name",
      header: copy.customers.name,
      cell: ({ row }) => (
        <Link
          to="/customers/$email"
          params={{ email: encodeURIComponent(row.original.email) }}
          className="link"
        >
          {row.original.name ?? row.original.email}
        </Link>
      ),
    },
    { id: "email", header: copy.customers.email, accessorKey: "email" },
    {
      id: "orders",
      header: copy.customers.orders,
      accessorKey: "orders",
      meta: { numeric: true },
    },
    {
      id: "spend",
      header: copy.customers.spend,
      cell: ({ row }) => price(row.original.spend),
      meta: { numeric: true },
    },
    {
      id: "last",
      header: copy.customers.lastOrder,
      cell: ({ row }) => formatDate(row.original.lastOrderAt),
      meta: { numeric: true },
    },
  ]

  return (
    <div className="screen" data-hook="customers">
      <PageHeader
        title={copy.customers.title}
        description={copy.customers.subtitle}
        actions={
          <Button
            variant="outline"
            onClick={() => downloadCsv("/v1/admin/customers/export.csv", "customers.csv")}
          >
            <Download />
            {copy.common.exportCsv}
          </Button>
        }
      />

      <div className="filters">
        <Field label={copy.common.search}>
          <Input
            value={search}
            placeholder={copy.customers.searchPlaceholder}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </Field>
        <Field label={copy.customers.sort}>
          <Select
            options={SORT_OPTIONS}
            value={sort}
            onValueChange={(value) => {
              setSort(value)
              setPage(1)
            }}
          />
        </Field>
        <Checkbox
          label={copy.customers.repeatOnly}
          checked={repeatOnly}
          onCheckedChange={(checked) => {
            setRepeatOnly(checked === true)
            setPage(1)
          }}
        />
      </div>

      <QueryView query={query} skeleton={<Skeleton height="24rem" />}>
        {(data) =>
          data.total === 0 && !q && !repeatOnly ? (
            <EmptyState
              icon={<Users />}
              title={copy.customers.empty}
              description={copy.customers.emptyHint}
            />
          ) : (
            <>
              <DataTable
                columns={columns}
                data={data.items}
                getRowId={(row) => row.email}
                emptyMessage={copy.customers.noMatches}
              />
              <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={setPage} />
            </>
          )
        }
      </QueryView>
    </div>
  )
}

export function CustomerDetailScreen() {
  const { email } = useParams({ from: "/customers/$email" })
  const query = useQuery({
    queryKey: ["customer", email],
    queryFn: () => api.get<CustomerDetail>(`/v1/admin/customers/${email}`),
  })

  return (
    <div className="screen" data-hook="customer-detail">
      <QueryView query={query} skeleton={<Skeleton height="30rem" />}>
        {(data) => (
          <>
            <PageHeader
              title={data.name ?? data.email}
              description={data.email}
              back={<Link to="/customers">{copy.common.backTo(copy.customers.back)}</Link>}
              meta={
                data.subscriberStatus === "subscribed" ? (
                  <Badge tone="success">{copy.customers.onList}</Badge>
                ) : data.subscriberStatus === "unsubscribed" ? (
                  <Badge tone="neutral">{copy.customers.unsubscribed}</Badge>
                ) : (
                  <Badge tone="neutral">{copy.customers.notOnList}</Badge>
                )
              }
            />

            <div className="stats">
              <StatCard label={copy.customers.spend} value={price(data.spend)} />
              <StatCard label={copy.customers.orders} value={data.paidOrderCount} />
              <StatCard label={copy.customers.averageOrder} value={price(data.averageOrder)} />
              <StatCard
                label={copy.customers.firstOrder}
                value={data.firstOrderAt ? formatDate(data.firstOrderAt) : copy.common.none}
              />
            </div>

            <div className="dashboard-grid">
              <Card>
                <CardHeader title={copy.customers.orderHistory} />
                <CardContent>
                  <ul className="customer-orders">
                    {data.orders.map((order) => (
                      <li className="customer-order" key={order.id}>
                        <Link
                          to="/orders"
                          search={{ page: 1, q: order.orderNumber }}
                          className="link mono"
                        >
                          {order.orderNumber}
                        </Link>
                        <span className="muted">
                          {copy.orders.statusLabel[order.status] ?? order.status}
                        </span>
                        <span className="clamp-2 muted">
                          {order.items.map((i) => `${i.size} ×${i.qty}`).join(", ")}
                        </span>
                        <span className="num">{price(order.total)}</span>
                        <span className="num muted">{formatDate(order.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>

              <div className="stack">
                <Card>
                  <CardHeader title={copy.customers.sizesBought} />
                  <CardContent>
                    <BarList
                      emptyMessage={copy.common.emptyTable}
                      rows={data.sizes.map((s) => ({ label: s.size, value: s.qty }))}
                    />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader title={copy.customers.contact} />
                  <CardContent>
                    <dl className="detail-list">
                      <dt>{copy.customers.phone}</dt>
                      <dd>{data.phone ?? copy.common.none}</dd>
                      <dt>{copy.orders.line}</dt>
                      <dd>{data.lineId ?? copy.common.none}</dd>
                      <dt>{copy.customers.lastAddress}</dt>
                      <dd>
                        {data.address
                          ? `${data.address.line1}, ${data.address.subdistrict}, ${data.address.district}, ${data.address.province} ${data.address.postalCode}`
                          : copy.common.none}
                      </dd>
                    </dl>
                  </CardContent>
                </Card>
              </div>
            </div>
          </>
        )}
      </QueryView>
    </div>
  )
}
