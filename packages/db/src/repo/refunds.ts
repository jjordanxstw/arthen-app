import { AppError } from "@arthen/core"
import { desc, eq, sql } from "drizzle-orm"
import type { Db, DbLike } from "../client"
import { orders, refunds } from "../schema"
import { transitionOrder } from "./orders"

export interface RefundInput {
  orderId: string
  amountMinor: number
  reason: string
  transferRef?: string
  /**
   * Close the order as `refunded`. Goes through the state machine, which also
   * returns the units to quota/stock — so `restocked` follows from this.
   */
  closeOrder: boolean
  actorId: string
}

/** Sum of every refund on an order, so a partial refund cannot exceed what was paid. */
export async function refundedSoFar(db: DbLike, orderId: string): Promise<number> {
  const rows = await db
    .select({ total: sql<number>`coalesce(sum(amount_minor), 0)::int` })
    .from(refunds)
    .where(eq(refunds.orderId, orderId))
  return rows[0]?.total ?? 0
}

export async function listRefunds(db: DbLike, orderId: string) {
  return db
    .select()
    .from(refunds)
    .where(eq(refunds.orderId, orderId))
    .orderBy(desc(refunds.createdAt))
}

/**
 * Records a refund, and optionally closes the order.
 *
 * The money itself moves by bank transfer outside this system — there is no
 * gateway to reverse. What this guarantees is that the record and the status
 * change commit together, and that the total refunded never exceeds the total
 * paid.
 */
export async function recordRefund(db: Db, input: RefundInput) {
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, input.orderId)).limit(1)
    if (!order) throw new AppError("NOT_FOUND", "Order not found")

    const already = await refundedSoFar(tx, order.id)
    if (already + input.amountMinor > order.totalMinor) {
      throw new AppError(
        "VALIDATION_ERROR",
        `That would refund more than was paid (${(order.totalMinor - already) / 100} left)`,
      )
    }

    // The state machine owns the inventory consequences; do that first so an
    // illegal transition aborts before the refund row exists.
    if (input.closeOrder) {
      await transitionOrder(tx as unknown as Db, {
        orderId: order.id,
        to: "refunded",
        actorId: input.actorId,
      })
    }

    const rows = await tx
      .insert(refunds)
      .values({
        orderId: order.id,
        amountMinor: input.amountMinor,
        reason: input.reason,
        transferRef: input.transferRef ?? null,
        restocked: input.closeOrder,
        closesOrder: input.closeOrder,
        createdBy: input.actorId,
      })
      .returning()
    return rows[0]
  })
}
