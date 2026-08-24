import type { AdminStats } from "@arthen/contracts"
import { money } from "@arthen/core"
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm"
import type { DbLike } from "../client"
import { orders, paymentProofs, payments, products, variants } from "../schema"

/** Start of "today" in Bangkok, expressed as a UTC instant. */
function bangkokStartOfDay(now: Date): Date {
  const bkk = new Date(now.getTime() + 7 * 3_600_000)
  bkk.setUTCHours(0, 0, 0, 0)
  return new Date(bkk.getTime() - 7 * 3_600_000)
}

export async function proofsPendingCount(db: DbLike): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(paymentProofs)
    .where(eq(paymentProofs.status, "pending"))
  return rows[0]?.count ?? 0
}

export async function claimedPerSize(db: DbLike) {
  return db
    .select({
      productName: products.name,
      size: variants.size,
      claimed: variants.claimed,
      quota: variants.quota,
      minQuantity: products.minQuantity,
    })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .where(and(eq(products.status, "active"), eq(products.sellingMode, "preorder")))
    .orderBy(products.sortOrder, variants.sortOrder)
}

export async function dashboardStats(db: DbLike, now: Date = new Date()): Promise<AdminStats> {
  const todayStart = bangkokStartOfDay(now)

  const [todayRows, revenueRows, pending, perSize, recent] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .where(gte(orders.createdAt, todayStart)),
    db
      .select({
        total: sql<number>`coalesce(sum(total_minor), 0)::int`,
        currency: orders.currency,
      })
      .from(orders)
      .where(
        inArray(orders.status, ["confirmed", "in_production", "packing", "shipped", "delivered"]),
      )
      .groupBy(orders.currency),
    proofsPendingCount(db),
    claimedPerSize(db),
    db.select().from(orders).orderBy(desc(orders.createdAt)).limit(8),
  ])

  const revenue = revenueRows[0]
  const minQuantity = perSize[0]?.minQuantity ?? null

  return {
    todayOrders: todayRows[0]?.count ?? 0,
    revenueThisDrop: money(revenue?.total ?? 0, revenue?.currency ?? "THB"),
    proofsPending: pending,
    claimedPerSize: perSize.map((row) => ({
      productName: row.productName,
      size: row.size,
      claimed: row.claimed,
      quota: row.quota,
    })),
    moq: {
      minQuantity,
      totalClaimed: perSize.reduce((acc, row) => acc + row.claimed, 0),
    },
    recentActivity: recent.map((o) => ({
      at: o.createdAt.toISOString(),
      label: `${o.orderNumber} — ${o.status.replace(/_/g, " ")}`,
    })),
  }
}

/** Everything the daily LINE summary needs, in one call. */
export async function dailySummaryData(db: DbLike, now: Date) {
  const [perSize, pending] = await Promise.all([claimedPerSize(db), proofsPendingCount(db)])
  return { perSize, proofsPending: pending, now }
}

export async function paymentsForOrderIds(db: DbLike, orderIds: string[]) {
  if (orderIds.length === 0) return []
  return db.select().from(payments).where(inArray(payments.orderId, orderIds))
}
