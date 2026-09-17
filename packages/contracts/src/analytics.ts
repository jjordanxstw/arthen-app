import { z } from "zod"
import { moneySchema } from "./common"
import { orderStatusSchema } from "./orders"

/**
 * Analytics wire shapes.
 *
 * Two sources, deliberately separate. Money and orders come from Postgres,
 * which is the only place they exist. Traffic comes from Cloudflare Web
 * Analytics, which is free, cookieless and — the point — never wakes the
 * database. `traffic` is nullable everywhere because that API can be
 * unconfigured or down, and a missing visitor count must not take the
 * revenue chart with it.
 */

/** The ranges the picker offers. `custom` carries explicit dates. */
export const ANALYTICS_RANGES = ["today", "7d", "30d", "90d", "12m", "ytd", "custom"] as const
export const analyticsRangeSchema = z.enum(ANALYTICS_RANGES)
export type AnalyticsRangeKey = z.infer<typeof analyticsRangeSchema>

export const analyticsQuerySchema = z
  .object({
    range: analyticsRangeSchema.default("30d"),
    /** Only read when range is "custom". */
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    /** Also compute the preceding window of the same length. */
    compare: z.coerce.boolean().default(true),
  })
  .refine((v) => v.range !== "custom" || (v.from && v.to), {
    message: "custom range needs from and to",
  })
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>

export const totalsSchema = z.object({
  orders: z.number().int(),
  revenue: moneySchema,
  units: z.number().int(),
  averageOrderValue: moneySchema,
  paidOrders: z.number().int(),
  expiredOrders: z.number().int(),
  cancelledOrders: z.number().int(),
  customers: z.number().int(),
})
export type AnalyticsTotals = z.infer<typeof totalsSchema>

export const seriesPointSchema = z.object({
  day: z.string(),
  orders: z.number().int(),
  revenueMinor: z.number().int(),
  units: z.number().int(),
})
export type SeriesPoint = z.infer<typeof seriesPointSchema>

/** Visitors and pageviews, when Cloudflare Web Analytics is configured. */
export const trafficSchema = z.object({
  visitors: z.number().int(),
  pageviews: z.number().int(),
  topPages: z.array(z.object({ path: z.string(), views: z.number().int() })),
  referrers: z.array(z.object({ source: z.string(), visits: z.number().int() })),
  countries: z.array(z.object({ code: z.string(), visits: z.number().int() })),
  daily: z.array(
    z.object({ day: z.string(), visitors: z.number().int(), pageviews: z.number().int() }),
  ),
})
export type Traffic = z.infer<typeof trafficSchema>

export const analyticsOverviewSchema = z.object({
  range: z.object({ from: z.string(), to: z.string() }),
  totals: totalsSchema,
  /** The same window, one span earlier. Null when compare was off. */
  previous: totalsSchema.nullable(),
  series: z.array(seriesPointSchema),
  statuses: z.array(z.object({ status: orderStatusSchema, count: z.number().int() })),
  traffic: trafficSchema.nullable(),
  /** Orders ÷ unique visitors. Null without traffic data. */
  conversionRate: z.number().nullable(),
})
export type AnalyticsOverview = z.infer<typeof analyticsOverviewSchema>

export const productPerformanceSchema = z.object({
  sku: z.string(),
  productName: z.string(),
  size: z.string(),
  units: z.number().int(),
  revenue: moneySchema,
})

export const inventoryHealthSchema = z.object({
  sku: z.string(),
  productName: z.string(),
  size: z.string(),
  sellingMode: z.enum(["preorder", "stocked"]),
  quota: z.number().int().nullable(),
  claimed: z.number().int(),
  stock: z.number().int(),
  reserved: z.number().int(),
  /** claimed ÷ quota for pre-orders, sold ÷ stock for stocked. Null if neither. */
  sellThrough: z.number().nullable(),
})

export const analyticsProductsSchema = z.object({
  top: z.array(productPerformanceSchema),
  sizeMix: z.array(z.object({ size: z.string(), units: z.number().int() })),
  inventory: z.array(inventoryHealthSchema),
})
export type AnalyticsProducts = z.infer<typeof analyticsProductsSchema>

export const analyticsCustomersSchema = z.object({
  total: z.number().int(),
  repeat: z.number().int(),
  newInRange: z.number().int(),
  repeatRate: z.number(),
  lifetimeValue: moneySchema,
  provinces: z.array(
    z.object({ province: z.string(), orders: z.number().int(), revenue: moneySchema }),
  ),
})
export type AnalyticsCustomers = z.infer<typeof analyticsCustomersSchema>

export const analyticsOperationsSchema = z.object({
  proofReviewHours: z.object({ p50: z.number().nullable(), p90: z.number().nullable() }),
  confirmToShipHours: z.object({ p50: z.number().nullable(), p90: z.number().nullable() }),
  paymentMix: z.array(
    z.object({ method: z.string(), count: z.number().int(), amount: moneySchema }),
  ),
})
export type AnalyticsOperations = z.infer<typeof analyticsOperationsSchema>
