import { analyticsQuerySchema } from "@arthen/contracts"
import {
  fillDays,
  fulfilmentSpeed,
  paymentMix,
  previousRange,
  provinceBreakdown,
  rebuildDailyMetrics,
  schema,
  seriesFor,
  totalsFor,
} from "@arthen/db"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { resolveRange } from "../src/routes/analytics"
import { checkoutBody, dbAvailable, seedCatalog, setupTestApi, type TestApi } from "./helpers"

const parse = (input: Record<string, unknown>) => analyticsQuerySchema.parse(input)

// 2026-09-17 12:00 Bangkok = 05:00 UTC.
const NOON_BKK = new Date("2026-09-17T05:00:00.000Z")
const bkkDate = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10)

describe("analytics ranges", () => {
  it("runs 'today' from Bangkok midnight to Bangkok midnight", () => {
    const range = resolveRange(parse({ range: "today" }), NOON_BKK)
    expect(bkkDate(range.from)).toBe("2026-09-17")
    // Half-open: `to` is the start of tomorrow, so today is fully included.
    expect(range.to.getTime() - range.from.getTime()).toBe(86_400_000)
    expect(range.to.getTime()).toBeGreaterThan(NOON_BKK.getTime())
  })

  it("includes today in every trailing window", () => {
    for (const key of ["7d", "30d", "90d", "12m"] as const) {
      const range = resolveRange(parse({ range: key }), NOON_BKK)
      expect(range.to.getTime()).toBeGreaterThan(NOON_BKK.getTime())
      expect(range.from.getTime()).toBeLessThan(NOON_BKK.getTime())
    }
  })

  it("sizes each trailing window to its name", () => {
    const days = (key: "7d" | "30d" | "90d") => {
      const r = resolveRange(parse({ range: key }), NOON_BKK)
      return Math.round((r.to.getTime() - r.from.getTime()) / 86_400_000)
    }
    expect(days("7d")).toBe(7)
    expect(days("30d")).toBe(30)
    expect(days("90d")).toBe(90)
  })

  it("starts year-to-date on 1 January, Bangkok", () => {
    const range = resolveRange(parse({ range: "ytd" }), NOON_BKK)
    expect(bkkDate(range.from)).toBe("2026-01-01")
  })

  it("reads a custom range inclusively at both ends", () => {
    const range = resolveRange(parse({ range: "custom", from: "2026-09-01", to: "2026-09-07" }))
    expect(bkkDate(range.from)).toBe("2026-09-01")
    // 7 days inclusive, so `to` lands on the 8th.
    expect(Math.round((range.to.getTime() - range.from.getTime()) / 86_400_000)).toBe(7)
  })

  it("rejects a custom range with no dates rather than inventing them", () => {
    expect(analyticsQuerySchema.safeParse({ range: "custom" }).success).toBe(false)
  })

  it("puts the comparison window immediately before, at the same length", () => {
    const range = resolveRange(parse({ range: "30d" }), NOON_BKK)
    const prev = previousRange(range)
    expect(prev.to.getTime()).toBe(range.from.getTime())
    expect(prev.to.getTime() - prev.from.getTime()).toBe(range.to.getTime() - range.from.getTime())
  })
})

describe("fillDays", () => {
  it("emits a point per day, zero-filling the quiet ones", () => {
    const range = resolveRange(parse({ range: "7d" }), NOON_BKK)
    const filled = fillDays([{ day: "2026-09-17", orders: 3, revenueMinor: 900, units: 4 }], range)
    expect(filled).toHaveLength(7)
    expect(filled.at(-1)).toEqual({ day: "2026-09-17", orders: 3, revenueMinor: 900, units: 4 })
    expect(filled[0]?.orders).toBe(0)
    // Strictly ascending, with no gaps — a chart draws this straight through.
    const days = filled.map((p) => p.day)
    expect([...days].sort()).toEqual(days)
  })
})

const available = await dbAvailable()

describe.runIf(available)("analytics over real orders", () => {
  let api: TestApi

  beforeAll(async () => {
    api = await setupTestApi()
  })
  afterAll(async () => {
    await api.close()
  })

  const range = () => resolveRange(parse({ range: "30d" }))

  it("counts an unpaid order but does not call it revenue", async () => {
    const { variantId } = await seedCatalog(api.db, { quota: 5, price: 100_000 })
    const res = await api.request("/v1/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "5.5.5.5" },
      body: JSON.stringify(checkoutBody(variantId, 2)),
    })
    expect(res.status).toBe(201)

    const before = await totalsFor(api.db, range())
    expect(before.orders).toBeGreaterThan(0)
    // pending_payment is not earned money.
    expect(before.paidOrders).toBe(0)
    expect(before.revenueMinor).toBe(0)
    expect(before.averageOrderValueMinor).toBe(0)
  })

  it("counts it once it is confirmed, and averages over paid orders only", async () => {
    const { variantId } = await seedCatalog(api.db, { quota: 5, price: 100_000 })
    const res = await api.request("/v1/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "6.6.6.6" },
      body: JSON.stringify(checkoutBody(variantId, 2)),
    })
    const { orderNumber } = (await res.json()) as { orderNumber: string }
    await api.db
      .update(schema.orders)
      .set({ status: "confirmed", confirmedAt: new Date() })
      .where(eq(schema.orders.orderNumber, orderNumber))

    const totals = await totalsFor(api.db, range())
    expect(totals.paidOrders).toBe(1)
    expect(totals.revenueMinor).toBeGreaterThan(0)
    expect(totals.averageOrderValueMinor).toBe(totals.revenueMinor)
    expect(totals.units).toBe(2)
  })

  it("builds a daily series that the range fills end to end", async () => {
    const r = range()
    const filled = fillDays(await seriesFor(api.db, r), r)
    expect(filled).toHaveLength(30)
    expect(filled.reduce((sum, p) => sum + p.orders, 0)).toBeGreaterThan(0)
  })

  // Regression: every date bound here goes through drizzle's typed column
  // comparisons. A Date interpolated into a bare sql fragment serialises with
  // toString() — "Wed Aug 19 2026 …" — which Postgres cannot parse, and the
  // whole route answers 500.
  it("runs the date-bounded aggregates without a parameter-type error", async () => {
    await expect(fulfilmentSpeed(api.db, range())).resolves.toBeDefined()
    await expect(paymentMix(api.db, range())).resolves.toBeInstanceOf(Array)
    await expect(provinceBreakdown(api.db, range())).resolves.toBeInstanceOf(Array)
  })

  it("rolls days up idempotently — a second pass changes nothing", async () => {
    const written = await rebuildDailyMetrics(api.db, new Date(), 30)
    expect(written).toBeGreaterThan(0)
    const first = await api.db.select().from(schema.dailyMetrics)
    await rebuildDailyMetrics(api.db, new Date(), 30)
    const second = await api.db.select().from(schema.dailyMetrics)
    expect(second).toEqual(first)
  })
})
