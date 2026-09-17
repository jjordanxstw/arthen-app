import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm"
import type { DbLike } from "../client"
import { orderItems, orders, subscribers } from "../schema"
import { EARNED_STATUSES } from "./analytics"

/**
 * Customers, assembled from orders.
 *
 * There is no customers table and deliberately so: checkout is guest-only, and
 * the email is already the identity everywhere else — order lookup, the
 * confirmation mail, the subscriber list. Adding a table would mean keeping two
 * records of the same person in step for no new capability.
 *
 * The cost is that two people sharing an inbox count as one, which is the same
 * assumption `/v1/orders/lookup` has always made.
 */

/** Orders whose money is ours. Spend and order counts mean these. */
const earned = () => inArray(orders.status, [...EARNED_STATUSES])

export interface CustomerRow {
  email: string
  name: string | null
  phone: string | null
  orders: number
  spendMinor: number
  firstOrderAt: string
  lastOrderAt: string
}

export interface CustomerListQuery {
  page: number
  pageSize: number
  q?: string
  /** Only people who have ordered more than once. */
  repeatOnly?: boolean
  sort?: "recent" | "spend" | "orders"
}

export async function listCustomers(db: DbLike, query: CustomerListQuery) {
  const search = query.q
    ? or(
        ilike(orders.email, `%${query.q}%`),
        ilike(orders.phone, `%${query.q}%`),
        sql`${orders.shippingAddress}->>'recipient' ILIKE ${`%${query.q}%`}`,
      )
    : undefined

  const grouped = db
    .select({
      email: orders.email,
      // The most recent name and phone win — people move house and change
      // numbers, and the latest order is the one worth calling back.
      name: sql<
        string | null
      >`(array_agg(${orders.shippingAddress}->>'recipient' ORDER BY ${orders.createdAt} DESC))[1]`,
      phone: sql<string | null>`(array_agg(${orders.phone} ORDER BY ${orders.createdAt} DESC))[1]`,
      orders: sql<number>`count(*)::int`,
      spendMinor: sql<number>`coalesce(sum(total_minor), 0)::int`,
      firstOrderAt: sql<string>`min(created_at)::text`,
      lastOrderAt: sql<string>`max(created_at)::text`,
    })
    .from(orders)
    .where(and(earned(), search))
    .groupBy(orders.email)
    .having(query.repeatOnly ? sql`count(*) > 1` : sql`true`)

  const order =
    query.sort === "spend"
      ? sql`coalesce(sum(total_minor), 0) DESC`
      : query.sort === "orders"
        ? sql`count(*) DESC`
        : sql`max(created_at) DESC`

  const rows = (await grouped
    .orderBy(order)
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize)) as CustomerRow[]

  const totalRows = await db
    .select({ email: orders.email })
    .from(orders)
    .where(and(earned(), search))
    .groupBy(orders.email)
    .having(query.repeatOnly ? sql`count(*) > 1` : sql`true`)

  return { rows, total: totalRows.length }
}

/**
 * One customer's whole history.
 *
 * Includes unpaid and expired orders, unlike the list — when someone writes in
 * about an order, the one they mean is often the one that lapsed.
 */
export async function getCustomer(db: DbLike, email: string) {
  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.email, email))
    .orderBy(desc(orders.createdAt))
  if (rows.length === 0) return null

  const paid = rows.filter((r) => (EARNED_STATUSES as readonly string[]).includes(r.status))
  const items = await db
    .select({
      orderId: orderItems.orderId,
      sku: orderItems.skuSnapshot,
      productName: orderItems.productNameSnapshot,
      size: orderItems.sizeSnapshot,
      qty: orderItems.qty,
      unitPriceMinor: orderItems.unitPriceMinor,
    })
    .from(orderItems)
    .where(
      inArray(
        orderItems.orderId,
        rows.map((r) => r.id),
      ),
    )

  const [subscriber] = await db
    .select({ status: subscribers.status })
    .from(subscribers)
    .where(eq(subscribers.email, email))
    .limit(1)

  const latest = rows[0]
  const spendMinor = paid.reduce((sum, r) => sum + r.totalMinor, 0)

  // Which sizes this person actually keeps buying — the thing worth knowing
  // before answering a "which size am I?" message.
  const sizes = new Map<string, number>()
  for (const item of items) sizes.set(item.size, (sizes.get(item.size) ?? 0) + item.qty)

  return {
    email,
    name: (latest?.shippingAddress as { recipient?: string } | null)?.recipient ?? null,
    phone: latest?.phone ?? null,
    lineId: latest?.lineId ?? null,
    address: latest?.shippingAddress ?? null,
    subscriberStatus: subscriber?.status ?? null,
    orderCount: rows.length,
    paidOrderCount: paid.length,
    spendMinor,
    averageOrderMinor: paid.length > 0 ? Math.round(spendMinor / paid.length) : 0,
    firstOrderAt: rows.at(-1)?.createdAt.toISOString() ?? null,
    lastOrderAt: latest?.createdAt.toISOString() ?? null,
    sizes: [...sizes.entries()].map(([size, qty]) => ({ size, qty })).sort((a, b) => b.qty - a.qty),
    orders: rows.map((row) => ({
      id: row.id,
      orderNumber: row.orderNumber,
      status: row.status,
      totalMinor: row.totalMinor,
      currency: row.currency,
      createdAt: row.createdAt.toISOString(),
      items: items
        .filter((i) => i.orderId === row.id)
        .map((i) => ({ sku: i.sku, productName: i.productName, size: i.size, qty: i.qty })),
    })),
  }
}
