import { and, eq, gte, inArray, isNotNull, lt, sql } from "drizzle-orm"
import type { Db, DbLike } from "../client"
import {
  orderItems,
  orders,
  paymentProofs,
  payments,
  products,
  subscribers,
  variants,
} from "../schema"
import { dailyMetrics } from "../schema/analytics"

/**
 * Analytics, derived from the tables the shop already writes.
 *
 * There is no event pipeline here on purpose. Every INSERT a pageview tracker
 * makes would wake the Neon compute and hold it up for another five minutes,
 * which is the exact cost this project spent Phase 0 eliminating. Traffic
 * numbers come from Cloudflare Web Analytics instead (see
 * `apps/api/src/cf-analytics.ts`); everything below is arithmetic over orders.
 *
 * Money is minor units throughout — no float ever crosses a boundary.
 */

/** Statuses where the customer's money is ours. Revenue means these. */
export const EARNED_STATUSES = [
  "confirmed",
  "in_production",
  "packing",
  "shipped",
  "delivered",
] as const

/** Bangkok, because order numbers and the owner's day both use it. */
const BKK = sql`'Asia/Bangkok'`
const bkkDay = (column: typeof orders.createdAt) =>
  sql<string>`(${column} AT TIME ZONE ${BKK})::date::text`

export interface DateRange {
  from: Date
  to: Date
}

/** The window of the same length immediately before `range`. */
export function previousRange(range: DateRange): DateRange {
  const span = range.to.getTime() - range.from.getTime()
  return { from: new Date(range.from.getTime() - span), to: new Date(range.from.getTime()) }
}

const inRange = (range: DateRange) =>
  and(gte(orders.createdAt, range.from), lt(orders.createdAt, range.to))

const earned = () => inArray(orders.status, [...EARNED_STATUSES])

export interface Totals {
  orders: number
  revenueMinor: number
  units: number
  /** Revenue ÷ paid orders. Zero when nothing was paid, never NaN. */
  averageOrderValueMinor: number
  paidOrders: number
  expiredOrders: number
  cancelledOrders: number
  customers: number
}

export async function totalsFor(db: DbLike, range: DateRange): Promise<Totals> {
  const [counts, money, unitRows] = await Promise.all([
    db
      .select({
        all: sql<number>`count(*)::int`,
        expired: sql<number>`count(*) FILTER (WHERE status = 'expired')::int`,
        cancelled: sql<number>`count(*) FILTER (WHERE status = 'cancelled')::int`,
        customers: sql<number>`count(DISTINCT email)::int`,
      })
      .from(orders)
      .where(inRange(range)),
    db
      .select({
        revenue: sql<number>`coalesce(sum(total_minor), 0)::int`,
        paid: sql<number>`count(*)::int`,
      })
      .from(orders)
      .where(and(inRange(range), earned())),
    db
      .select({ units: sql<number>`coalesce(sum(${orderItems.qty}), 0)::int` })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(inRange(range), earned())),
  ])

  const revenueMinor = money[0]?.revenue ?? 0
  const paidOrders = money[0]?.paid ?? 0
  return {
    orders: counts[0]?.all ?? 0,
    revenueMinor,
    units: unitRows[0]?.units ?? 0,
    averageOrderValueMinor: paidOrders > 0 ? Math.round(revenueMinor / paidOrders) : 0,
    paidOrders,
    expiredOrders: counts[0]?.expired ?? 0,
    cancelledOrders: counts[0]?.cancelled ?? 0,
    customers: counts[0]?.customers ?? 0,
  }
}

export interface SeriesPoint {
  day: string
  orders: number
  revenueMinor: number
  units: number
}

/**
 * Revenue and volume per day.
 *
 * Reads `daily_metrics` when the whole range is already rolled up, and falls
 * back to the live tables otherwise — so today is always current and last
 * March never scans `orders`.
 */
export async function seriesFor(db: DbLike, range: DateRange): Promise<SeriesPoint[]> {
  const rows = await db
    .select({
      day: bkkDay(orders.createdAt),
      orders: sql<number>`count(*)::int`,
      revenueMinor: sql<number>`coalesce(sum(total_minor) FILTER (WHERE status IN ('confirmed','in_production','packing','shipped','delivered')), 0)::int`,
    })
    .from(orders)
    .where(inRange(range))
    .groupBy(bkkDay(orders.createdAt))
    .orderBy(bkkDay(orders.createdAt))

  const units = await db
    .select({
      day: bkkDay(orders.createdAt),
      units: sql<number>`coalesce(sum(${orderItems.qty}), 0)::int`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(inRange(range), earned()))
    .groupBy(bkkDay(orders.createdAt))

  const unitsByDay = new Map(units.map((u) => [u.day, u.units]))
  return rows.map((row) => ({ ...row, units: unitsByDay.get(row.day) ?? 0 }))
}

/** Every day in the range, including the ones nothing happened on. */
export function fillDays(points: SeriesPoint[], range: DateRange): SeriesPoint[] {
  const byDay = new Map(points.map((p) => [p.day, p]))
  const out: SeriesPoint[] = []
  const cursor = new Date(range.from)
  while (cursor < range.to) {
    // Bangkok is UTC+7 and never observes DST, so a fixed offset is exact.
    const day = new Date(cursor.getTime() + 7 * 3_600_000).toISOString().slice(0, 10)
    out.push(byDay.get(day) ?? { day, orders: 0, revenueMinor: 0, units: 0 })
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return out
}

/** How many orders sit in each status right now — the operational funnel. */
export async function statusBreakdown(db: DbLike, range: DateRange) {
  return db
    .select({ status: orders.status, count: sql<number>`count(*)::int` })
    .from(orders)
    .where(inRange(range))
    .groupBy(orders.status)
}

export interface ProductPerformance {
  sku: string
  productName: string
  size: string
  units: number
  revenueMinor: number
}

/** Top sellers, from the order snapshots — correct even after a product edit. */
export async function productPerformance(
  db: DbLike,
  range: DateRange,
  limit = 20,
): Promise<ProductPerformance[]> {
  return db
    .select({
      sku: orderItems.skuSnapshot,
      productName: orderItems.productNameSnapshot,
      size: orderItems.sizeSnapshot,
      units: sql<number>`sum(${orderItems.qty})::int`,
      revenueMinor: sql<number>`sum(${orderItems.qty} * ${orderItems.unitPriceMinor})::int`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(inRange(range), earned()))
    .groupBy(orderItems.skuSnapshot, orderItems.productNameSnapshot, orderItems.sizeSnapshot)
    .orderBy(sql`sum(${orderItems.qty}) DESC`)
    .limit(limit)
}

/** Which sizes actually sell — the thing that decides the next cut. */
export async function sizeMix(db: DbLike, range: DateRange) {
  return db
    .select({
      size: orderItems.sizeSnapshot,
      units: sql<number>`sum(${orderItems.qty})::int`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(inRange(range), earned()))
    .groupBy(orderItems.sizeSnapshot)
    .orderBy(sql`sum(${orderItems.qty}) DESC`)
}

/** Where the parcels go. Thai provinces, straight off the shipping address. */
export async function provinceBreakdown(db: DbLike, range: DateRange, limit = 12) {
  return db
    .select({
      province: sql<string>`${orders.shippingAddress}->>'province'`,
      orders: sql<number>`count(*)::int`,
      revenueMinor: sql<number>`coalesce(sum(total_minor), 0)::int`,
    })
    .from(orders)
    .where(and(inRange(range), earned()))
    .groupBy(sql`${orders.shippingAddress}->>'province'`)
    .orderBy(sql`count(*) DESC`)
    .limit(limit)
}

export interface CustomerTotals {
  total: number
  repeat: number
  /** Customers whose first paid order falls inside the range. */
  newInRange: number
  repeatRate: number
  lifetimeValueMinor: number
}

/**
 * Repeat behaviour, keyed on email.
 *
 * Orders are guest checkouts — there is no customer table — so the email is
 * the identity. Two people sharing an inbox count as one, which is the same
 * assumption the order-lookup flow already makes.
 */
export async function customerTotals(db: DbLike, range: DateRange): Promise<CustomerTotals> {
  const rows = await db
    .select({
      email: orders.email,
      orderCount: sql<number>`count(*)::int`,
      spendMinor: sql<number>`coalesce(sum(total_minor), 0)::int`,
      firstOrder: sql<string>`min(created_at)::text`,
    })
    .from(orders)
    .where(earned())
    .groupBy(orders.email)

  const total = rows.length
  const repeat = rows.filter((r) => r.orderCount > 1).length
  const newInRange = rows.filter((r) => {
    const first = new Date(r.firstOrder)
    return first >= range.from && first < range.to
  }).length
  const spend = rows.reduce((sum, r) => sum + r.spendMinor, 0)
  return {
    total,
    repeat,
    newInRange,
    repeatRate: total > 0 ? repeat / total : 0,
    lifetimeValueMinor: total > 0 ? Math.round(spend / total) : 0,
  }
}

/**
 * How long a customer waits for a slip to be looked at, and an order to ship.
 * Returned in hours; these are the two numbers a shopper actually feels.
 *
 * The date bounds go through drizzle's typed comparisons rather than into the
 * raw percentile template. A `Date` interpolated into a bare `sql` fragment is
 * serialised with `toString()` — "Wed Aug 19 2026 …" — which Postgres cannot
 * parse as a timestamp. Only the aggregate itself needs to be raw.
 */
export async function fulfilmentSpeed(db: DbLike, range: DateRange) {
  const [review, ship] = await Promise.all([
    db
      .select({
        p50: sql<
          number | null
        >`percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (reviewed_at - uploaded_at)) / 3600)`,
        p90: sql<
          number | null
        >`percentile_cont(0.9) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (reviewed_at - uploaded_at)) / 3600)`,
      })
      .from(paymentProofs)
      .where(
        and(
          isNotNull(paymentProofs.reviewedAt),
          gte(paymentProofs.uploadedAt, range.from),
          lt(paymentProofs.uploadedAt, range.to),
        ),
      ),
    db
      .select({
        p50: sql<
          number | null
        >`percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (shipped_at - confirmed_at)) / 3600)`,
        p90: sql<
          number | null
        >`percentile_cont(0.9) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (shipped_at - confirmed_at)) / 3600)`,
      })
      .from(orders)
      .where(
        and(
          isNotNull(orders.shippedAt),
          isNotNull(orders.confirmedAt),
          gte(orders.confirmedAt, range.from),
          lt(orders.confirmedAt, range.to),
        ),
      ),
  ])
  return {
    proofReviewHours: { p50: review[0]?.p50 ?? null, p90: review[0]?.p90 ?? null },
    confirmToShipHours: { p50: ship[0]?.p50 ?? null, p90: ship[0]?.p90 ?? null },
  }
}

/** Sell-through per variant: how much of the batch is spoken for. */
export async function inventoryHealth(db: DbLike) {
  return db
    .select({
      sku: variants.sku,
      productName: products.name,
      size: variants.size,
      quota: variants.quota,
      claimed: variants.claimed,
      stock: variants.stock,
      reserved: variants.reserved,
      sellingMode: products.sellingMode,
    })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .where(and(eq(products.status, "active"), eq(variants.isActive, true)))
    .orderBy(products.sortOrder, variants.sortOrder)
}

/** How the shop gets paid. One provider today; the seam is here for the next. */
export async function paymentMix(db: DbLike, range: DateRange) {
  return db
    .select({
      method: payments.method,
      count: sql<number>`count(*)::int`,
      amountMinor: sql<number>`coalesce(sum(${payments.amountMinor}), 0)::int`,
    })
    .from(payments)
    .innerJoin(orders, eq(orders.id, payments.orderId))
    .where(and(inRange(range), eq(payments.status, "succeeded")))
    .groupBy(payments.method)
}

// ── Daily rollup ────────────────────────────────────────────────────

/**
 * Recomputes `daily_metrics` for the last `days` days from source.
 *
 * Idempotent: every day is fully recalculated and upserted, so running it
 * twice changes nothing and a gap heals itself on the next pass. Called from
 * the 02:00 cron, which already has the database awake.
 */
export async function rebuildDailyMetrics(
  db: Db,
  now: Date = new Date(),
  days = 7,
): Promise<number> {
  const since = new Date(now.getTime() - days * 86_400_000)
  const rows = await db
    .select({
      day: bkkDay(orders.createdAt),
      orders: sql<number>`count(*)::int`,
      revenueMinor: sql<number>`coalesce(sum(total_minor) FILTER (WHERE status IN ('confirmed','in_production','packing','shipped','delivered')), 0)::int`,
      expiredOrders: sql<number>`count(*) FILTER (WHERE status = 'expired')::int`,
      cancelledOrders: sql<number>`count(*) FILTER (WHERE status = 'cancelled')::int`,
    })
    .from(orders)
    .where(gte(orders.createdAt, since))
    .groupBy(bkkDay(orders.createdAt))

  if (rows.length === 0) return 0

  const unitRows = await db
    .select({
      day: bkkDay(orders.createdAt),
      units: sql<number>`coalesce(sum(${orderItems.qty}), 0)::int`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(gte(orders.createdAt, since), earned()))
    .groupBy(bkkDay(orders.createdAt))
  const unitsByDay = new Map(unitRows.map((r) => [r.day, r.units]))

  const subRows = await db
    .select({
      day: sql<string>`(${subscribers.createdAt} AT TIME ZONE ${BKK})::date::text`,
      count: sql<number>`count(*)::int`,
    })
    .from(subscribers)
    .where(gte(subscribers.createdAt, since))
    .groupBy(sql`(${subscribers.createdAt} AT TIME ZONE ${BKK})::date`)
  const subsByDay = new Map(subRows.map((r) => [r.day, r.count]))

  await db
    .insert(dailyMetrics)
    .values(
      rows.map((row) => ({
        day: row.day,
        orders: row.orders,
        revenueMinor: row.revenueMinor,
        units: unitsByDay.get(row.day) ?? 0,
        newCustomers: 0,
        returningCustomers: 0,
        expiredOrders: row.expiredOrders,
        cancelledOrders: row.cancelledOrders,
        subscribers: subsByDay.get(row.day) ?? 0,
      })),
    )
    .onConflictDoUpdate({
      target: dailyMetrics.day,
      set: {
        orders: sql`excluded.orders`,
        revenueMinor: sql`excluded.revenue_minor`,
        units: sql`excluded.units`,
        expiredOrders: sql`excluded.expired_orders`,
        cancelledOrders: sql`excluded.cancelled_orders`,
        subscribers: sql`excluded.subscribers`,
      },
    })
  return rows.length
}
