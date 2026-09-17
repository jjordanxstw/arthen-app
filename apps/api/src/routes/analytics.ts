import { type AnalyticsQuery, analyticsQuerySchema } from "@arthen/contracts"
import { money } from "@arthen/core"
import {
  customerTotals,
  type DateRange,
  fillDays,
  fulfilmentSpeed,
  inventoryHealth,
  paymentMix,
  previousRange,
  productPerformance,
  provinceBreakdown,
  seriesFor,
  sizeMix,
  statusBreakdown,
  totalsFor,
} from "@arthen/db"
import { zValidator } from "@hono/zod-validator"
import { Hono } from "hono"
import type { AppEnv } from "../app"
import { requireAdmin } from "../auth"
import { fetchTraffic } from "../cf-analytics"

export const analyticsRoutes = new Hono<AppEnv>()

analyticsRoutes.use("*", requireAdmin)

/**
 * Analytics responses are cached in KV for ten minutes.
 *
 * Opening the dashboard runs a dozen aggregates; refreshing it three times
 * while reading should not run them three more times, and every one of those
 * runs would hold the Neon compute up for another five minutes. Ten minutes is
 * far inside how often these numbers meaningfully move.
 */
const CACHE_TTL_SECONDS = 600

async function cached<T>(kv: KVNamespace, key: string, build: () => Promise<T>): Promise<T> {
  try {
    const hit = await kv.get(key, "json")
    if (hit) return hit as T
  } catch (error) {
    console.warn("analytics cache: KV read failed", error)
  }
  const value = await build()
  try {
    await kv.put(key, JSON.stringify(value), { expirationTtl: CACHE_TTL_SECONDS })
  } catch (error) {
    console.warn("analytics cache: KV write failed", error)
  }
  return value
}

/** Bangkok midnight, expressed as the UTC instant it happens at. */
function bangkokStartOfDay(d: Date): Date {
  const bkk = new Date(d.getTime() + 7 * 3_600_000)
  bkk.setUTCHours(0, 0, 0, 0)
  return new Date(bkk.getTime() - 7 * 3_600_000)
}

/**
 * Turns the picker's choice into a half-open [from, to).
 *
 * `to` is the start of tomorrow, so "today" includes everything up to now and
 * the boundary never double-counts an order.
 */
export function resolveRange(query: AnalyticsQuery, now: Date = new Date()): DateRange {
  const startToday = bangkokStartOfDay(now)
  const tomorrow = new Date(startToday.getTime() + 86_400_000)
  const back = (days: number) => new Date(tomorrow.getTime() - days * 86_400_000)

  switch (query.range) {
    case "today":
      return { from: startToday, to: tomorrow }
    case "7d":
      return { from: back(7), to: tomorrow }
    case "90d":
      return { from: back(90), to: tomorrow }
    case "12m":
      return { from: back(365), to: tomorrow }
    case "ytd": {
      const bkk = new Date(now.getTime() + 7 * 3_600_000)
      const jan1 = Date.UTC(bkk.getUTCFullYear(), 0, 1) - 7 * 3_600_000
      return { from: new Date(jan1), to: tomorrow }
    }
    case "custom":
      return {
        from: new Date(`${query.from}T00:00:00+07:00`),
        to: new Date(new Date(`${query.to}T00:00:00+07:00`).getTime() + 86_400_000),
      }
    default:
      return { from: back(30), to: tomorrow }
  }
}

const cacheKey = (name: string, q: AnalyticsQuery) =>
  `analytics:${name}:${q.range}:${q.from ?? ""}:${q.to ?? ""}:${q.compare}`

const toTotals = (t: Awaited<ReturnType<typeof totalsFor>>) => ({
  orders: t.orders,
  revenue: money(t.revenueMinor, "THB"),
  units: t.units,
  averageOrderValue: money(t.averageOrderValueMinor, "THB"),
  paidOrders: t.paidOrders,
  expiredOrders: t.expiredOrders,
  cancelledOrders: t.cancelledOrders,
  customers: t.customers,
})

analyticsRoutes.get("/overview", zValidator("query", analyticsQuerySchema), async (c) => {
  const q = c.req.valid("query")
  const range = resolveRange(q)
  const db = c.get("db")

  const body = await cached(c.env.KV, cacheKey("overview", q), async () => {
    const [totals, previous, series, statuses, traffic] = await Promise.all([
      totalsFor(db, range),
      q.compare ? totalsFor(db, previousRange(range)) : Promise.resolve(null),
      seriesFor(db, range),
      statusBreakdown(db, range),
      fetchTraffic(c.get("config"), range),
    ])
    return {
      range: { from: range.from.toISOString(), to: range.to.toISOString() },
      totals: toTotals(totals),
      previous: previous ? toTotals(previous) : null,
      series: fillDays(series, range),
      statuses,
      traffic,
      // Orders per unique visitor. Null rather than zero when we cannot see
      // traffic — a missing denominator is not a 0% conversion rate.
      conversionRate: traffic && traffic.visitors > 0 ? totals.orders / traffic.visitors : null,
    }
  })
  return c.json(body)
})

analyticsRoutes.get("/products", zValidator("query", analyticsQuerySchema), async (c) => {
  const q = c.req.valid("query")
  const range = resolveRange(q)
  const db = c.get("db")

  const body = await cached(c.env.KV, cacheKey("products", q), async () => {
    const [top, sizes, inventory] = await Promise.all([
      productPerformance(db, range),
      sizeMix(db, range),
      inventoryHealth(db),
    ])
    return {
      top: top.map((row) => ({
        sku: row.sku,
        productName: row.productName,
        size: row.size,
        units: row.units,
        revenue: money(row.revenueMinor, "THB"),
      })),
      sizeMix: sizes,
      inventory: inventory.map((row) => ({
        sku: row.sku,
        productName: row.productName,
        size: row.size,
        sellingMode: row.sellingMode,
        quota: row.quota,
        claimed: row.claimed,
        stock: row.stock,
        reserved: row.reserved,
        // Pre-orders fill a quota; stocked lines sell down a shelf. A variant
        // with neither (unlimited pre-order) has no fraction to report.
        sellThrough:
          row.sellingMode === "preorder"
            ? row.quota && row.quota > 0
              ? row.claimed / row.quota
              : null
            : row.stock > 0
              ? row.reserved / row.stock
              : null,
      })),
    }
  })
  return c.json(body)
})

analyticsRoutes.get("/customers", zValidator("query", analyticsQuerySchema), async (c) => {
  const q = c.req.valid("query")
  const range = resolveRange(q)
  const db = c.get("db")

  const body = await cached(c.env.KV, cacheKey("customers", q), async () => {
    const [totals, provinces] = await Promise.all([
      customerTotals(db, range),
      provinceBreakdown(db, range),
    ])
    return {
      total: totals.total,
      repeat: totals.repeat,
      newInRange: totals.newInRange,
      repeatRate: totals.repeatRate,
      lifetimeValue: money(totals.lifetimeValueMinor, "THB"),
      provinces: provinces.map((row) => ({
        province: row.province ?? "—",
        orders: row.orders,
        revenue: money(row.revenueMinor, "THB"),
      })),
    }
  })
  return c.json(body)
})

analyticsRoutes.get("/operations", zValidator("query", analyticsQuerySchema), async (c) => {
  const q = c.req.valid("query")
  const range = resolveRange(q)
  const db = c.get("db")

  const body = await cached(c.env.KV, cacheKey("operations", q), async () => {
    const [speed, mix] = await Promise.all([fulfilmentSpeed(db, range), paymentMix(db, range)])
    return {
      ...speed,
      paymentMix: mix.map((row) => ({
        method: row.method,
        count: row.count,
        amount: money(row.amountMinor, "THB"),
      })),
    }
  })
  return c.json(body)
})
