import { AppError, assertTransition, nextStatuses, type OrderStatus } from "@arthen/core"
import { and, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm"
import type { PgUpdateSetSource } from "drizzle-orm/pg-core"
import type { Db, DbLike } from "../client"
import {
  inventoryMovements,
  orderItems,
  orders,
  paymentProofs,
  payments,
  reservations,
  shipments,
} from "../schema"
import { confirmReservation, releaseQuota, releaseStock } from "../sql"

// ── Shared loaders ──────────────────────────────────────────────────

/**
 * The status write, and its line in the order's history.
 *
 * Every place that moves an order sets its status through this, so the
 * tracking page can put a day and an hour on each stage: the history is
 * appended in SQL (`||` on jsonb) inside the same UPDATE, and so cannot drift
 * from the status it records. The three *At columns stay for what reads them.
 */
export function stamped(status: OrderStatus, at: Date) {
  const stamp = JSON.stringify([{ status, at: at.toISOString() }])
  return {
    status,
    statusHistory: sql`${orders.statusHistory} || ${stamp}::jsonb`,
  }
}

export async function getOrderByNumber(db: DbLike, orderNumber: string) {
  const rows = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1)
  return rows[0] ?? null
}

export async function getOrderById(db: DbLike, id: string) {
  const rows = await db.select().from(orders).where(eq(orders.id, id)).limit(1)
  return rows[0] ?? null
}

export async function getOrderItems(db: DbLike, orderId: string) {
  return db.select().from(orderItems).where(eq(orderItems.orderId, orderId))
}

export async function getLatestPayment(db: DbLike, orderId: string) {
  const rows = await db
    .select()
    .from(payments)
    .where(eq(payments.orderId, orderId))
    .orderBy(desc(payments.createdAt))
    .limit(1)
  return rows[0] ?? null
}

export async function getLatestProof(db: DbLike, paymentId: string) {
  const rows = await db
    .select()
    .from(paymentProofs)
    .where(eq(paymentProofs.paymentId, paymentId))
    .orderBy(desc(paymentProofs.uploadedAt))
    .limit(1)
  return rows[0] ?? null
}

export async function getShipment(db: DbLike, orderId: string) {
  const rows = await db
    .select()
    .from(shipments)
    .where(eq(shipments.orderId, orderId))
    .orderBy(desc(shipments.shippedAt))
    .limit(1)
  return rows[0] ?? null
}

// ── Customer flows ──────────────────────────────────────────────────

export interface SubmitProofInput {
  orderNumber: string
  r2Key: string
  declaredAmountMinor?: number
  paidAtDeclared?: Date
  now?: Date
}

/** Slip upload: moves the order to payment_submitted and parks the proof for review. */
export async function submitProof(db: Db, input: SubmitProofInput) {
  const now = input.now ?? new Date()
  return db.transaction(async (tx) => {
    const order = await getOrderByNumber(tx, input.orderNumber)
    if (!order) throw new AppError("NOT_FOUND", "Order not found")
    if (order.status === "expired" || order.status === "cancelled") {
      throw new AppError("ORDER_EXPIRED", "This order has expired — its items were released")
    }
    if (order.status !== "pending_payment" && order.status !== "payment_submitted") {
      throw new AppError("VALIDATION_ERROR", "Payment for this order is already settled")
    }
    const payment = await getLatestPayment(tx, order.id)
    if (!payment) throw new AppError("INTERNAL", "Order has no payment record")

    if (order.status === "pending_payment") {
      assertTransition(order.status, "payment_submitted")
      const moved = await tx
        .update(orders)
        .set(stamped("payment_submitted", now))
        .where(and(eq(orders.id, order.id), eq(orders.status, "pending_payment")))
        .returning({ id: orders.id })
      // Zero rows means the expiry cron won the race — the hold is gone.
      if (moved.length === 0) {
        throw new AppError("ORDER_EXPIRED", "This order expired just now — its items were released")
      }
    }

    await tx
      .update(payments)
      .set({ status: "submitted", updatedAt: now })
      .where(eq(payments.id, payment.id))

    const inserted = await tx
      .insert(paymentProofs)
      .values({
        paymentId: payment.id,
        r2Key: input.r2Key,
        declaredAmountMinor: input.declaredAmountMinor ?? null,
        paidAtDeclared: input.paidAtDeclared ?? null,
        status: "pending",
        uploadedAt: now,
      })
      .returning()
    return { order, proof: inserted[0] }
  })
}

// ── Admin flows ─────────────────────────────────────────────────────

export interface ReviewInput {
  orderId: string
  reviewerId: string
  now?: Date
}

/** Approve the pending slip: order → confirmed, reservation consumed, movements written. */
export async function approveProof(db: Db, input: ReviewInput) {
  const now = input.now ?? new Date()
  return db.transaction(async (tx) => {
    const order = await getOrderById(tx, input.orderId)
    if (!order) throw new AppError("NOT_FOUND", "Order not found")
    assertTransition(order.status, "confirmed", order.sellingMode)

    const payment = await getLatestPayment(tx, order.id)
    const proof = payment ? await getLatestProof(tx, payment.id) : null
    if (!payment || !proof || proof.status !== "pending") {
      throw new AppError("VALIDATION_ERROR", "No pending payment slip to approve")
    }

    const moved = await tx
      .update(orders)
      .set({ ...stamped("confirmed", now), confirmedAt: now })
      .where(and(eq(orders.id, order.id), eq(orders.status, "payment_submitted")))
      .returning({ id: orders.id })
    if (moved.length === 0) {
      throw new AppError("INVALID_TRANSITION", "Order changed while reviewing — reload and retry")
    }

    await tx
      .update(paymentProofs)
      .set({ status: "approved", reviewedAt: now, reviewedBy: input.reviewerId })
      .where(eq(paymentProofs.id, proof.id))
    await tx
      .update(payments)
      .set({ status: "succeeded", updatedAt: now })
      .where(eq(payments.id, payment.id))

    const consumed = await confirmReservation(tx, order.id)
    const stockSales = consumed.filter((c) => c.mode === "stock")
    if (stockSales.length > 0) {
      await tx.insert(inventoryMovements).values(
        stockSales.map((c) => ({
          variantId: c.variantId,
          delta: -c.qty,
          mode: "stock" as const,
          reason: "sale" as const,
          refType: "order",
          refId: order.id,
          actorId: input.reviewerId,
        })),
      )
    }
    return { order: { ...order, status: "confirmed" as OrderStatus } }
  })
}

export interface RejectInput extends ReviewInput {
  reason: string
  /** How long the customer gets to re-upload before the hold expires. */
  extendHours?: number
}

/** Reject the slip: order back to pending_payment with a fresh upload window. */
export async function rejectProof(db: Db, input: RejectInput) {
  const now = input.now ?? new Date()
  const newExpiry = new Date(now.getTime() + (input.extendHours ?? 24) * 3_600_000)
  return db.transaction(async (tx) => {
    const order = await getOrderById(tx, input.orderId)
    if (!order) throw new AppError("NOT_FOUND", "Order not found")
    assertTransition(order.status, "pending_payment")

    const payment = await getLatestPayment(tx, order.id)
    const proof = payment ? await getLatestProof(tx, payment.id) : null
    if (!payment || !proof || proof.status !== "pending") {
      throw new AppError("VALIDATION_ERROR", "No pending payment slip to reject")
    }

    await tx
      .update(orders)
      .set({ ...stamped("pending_payment", now), expiresAt: newExpiry })
      .where(eq(orders.id, order.id))
    await tx
      .update(paymentProofs)
      .set({
        status: "rejected",
        rejectReason: input.reason,
        reviewedAt: now,
        reviewedBy: input.reviewerId,
      })
      .where(eq(paymentProofs.id, proof.id))
    await tx
      .update(payments)
      .set({ status: "pending", updatedAt: now })
      .where(eq(payments.id, payment.id))
    await tx
      .update(reservations)
      .set({ expiresAt: newExpiry })
      .where(and(eq(reservations.orderId, order.id), eq(reservations.released, false)))

    return { order: { ...order, status: "pending_payment" as OrderStatus }, newExpiry }
  })
}

/**
 * Confirms an order that was paid outside the site — cash in hand, a transfer
 * shown on a phone — so no slip will ever be uploaded.
 *
 * Mirrors `approveProof` minus the proof: the payment row goes to succeeded,
 * the reservation is consumed, stock sales hit the ledger. The state machine
 * has no pending_payment → confirmed edge, so the two legal hops are asserted
 * in turn and the row moves once; the invariant that no status change skips
 * `assertTransition` holds, just for a path with no intermediate stop.
 */
export async function markOrderPaidManually(
  db: Db,
  input: { orderId: string; actorId: string; now?: Date },
) {
  const now = input.now ?? new Date()
  return db.transaction(async (tx) => {
    const order = await getOrderById(tx, input.orderId)
    if (!order) throw new AppError("NOT_FOUND", "Order not found")
    assertTransition(order.status, "payment_submitted", order.sellingMode)
    assertTransition("payment_submitted", "confirmed", order.sellingMode)

    const moved = await tx
      .update(orders)
      .set({ ...stamped("confirmed", now), confirmedAt: now })
      .where(and(eq(orders.id, order.id), eq(orders.status, order.status)))
      .returning({ id: orders.id })
    if (moved.length === 0) {
      throw new AppError("INVALID_TRANSITION", "Order changed underneath you — reload and retry")
    }

    await tx
      .update(payments)
      .set({ status: "succeeded", updatedAt: now })
      .where(
        and(eq(payments.orderId, order.id), inArray(payments.status, ["pending", "submitted"])),
      )

    const consumed = await confirmReservation(tx, order.id)
    const stockSales = consumed.filter((c) => c.mode === "stock")
    if (stockSales.length > 0) {
      await tx.insert(inventoryMovements).values(
        stockSales.map((c) => ({
          variantId: c.variantId,
          delta: -c.qty,
          mode: "stock" as const,
          reason: "sale" as const,
          refType: "order",
          refId: order.id,
          actorId: input.actorId,
        })),
      )
    }
    return { order: { ...order, status: "confirmed" as OrderStatus } }
  })
}

export interface TransitionInput {
  orderId: string
  to: OrderStatus
  actorId: string
  now?: Date
}

/**
 * Generic admin transition. Every path goes through assertTransition, and the
 * inventory consequences of cancel/refund/expire are handled here so counters
 * and the movement ledger never drift.
 */
export async function transitionOrder(db: Db, input: TransitionInput) {
  const now = input.now ?? new Date()
  return db.transaction(async (tx) => {
    const order = await getOrderById(tx, input.orderId)
    if (!order) throw new AppError("NOT_FOUND", "Order not found")
    const from = order.status
    assertTransition(from, input.to, order.sellingMode)

    const patch: PgUpdateSetSource<typeof orders> = stamped(input.to, now)
    if (input.to === "confirmed") patch.confirmedAt = now
    if (input.to === "shipped") patch.shippedAt = now
    if (input.to === "cancelled") patch.cancelledAt = now

    const moved = await tx
      .update(orders)
      .set(patch)
      .where(and(eq(orders.id, order.id), eq(orders.status, from)))
      .returning({ id: orders.id })
    if (moved.length === 0) {
      throw new AppError("INVALID_TRANSITION", "Order changed underneath you — reload and retry")
    }

    // Releasing an unpaid hold (cancel/expire from pending states).
    if ((input.to === "cancelled" || input.to === "expired") && isOpenState(from)) {
      await releaseHold(tx, order.id, input.actorId, now)
      await tx
        .update(payments)
        .set({ status: input.to === "expired" ? "expired" : "failed", updatedAt: now })
        .where(
          and(eq(payments.orderId, order.id), inArray(payments.status, ["pending", "submitted"])),
        )
    }

    // Undoing a confirmed sale (cancel/refund after payment approval).
    if ((input.to === "cancelled" || input.to === "refunded") && isPostConfirm(from)) {
      await returnSoldInventory(tx, order.id, order.sellingMode, input.actorId)
      if (input.to === "refunded") {
        await tx
          .update(payments)
          .set({ status: "refunded", updatedAt: now })
          .where(and(eq(payments.orderId, order.id), eq(payments.status, "succeeded")))
      }
    }

    if (input.to === "delivered") {
      await tx
        .update(shipments)
        .set({ status: "delivered", deliveredAt: now })
        .where(eq(shipments.orderId, order.id))
    }

    return { from, to: input.to }
  })
}

const isOpenState = (s: OrderStatus): boolean =>
  s === "pending_payment" || s === "payment_submitted"
const isPostConfirm = (s: OrderStatus): boolean => s === "confirmed" || s === "in_production"

/** Release the not-yet-consumed reservations of an order (admin cancel of unpaid order). */
async function releaseHold(db: DbLike, orderId: string, actorId: string, _now: Date) {
  const held = await db
    .update(reservations)
    .set({ released: true })
    .where(and(eq(reservations.orderId, orderId), eq(reservations.released, false)))
    .returning({
      variantId: reservations.variantId,
      qty: reservations.qty,
      mode: reservations.mode,
    })
  for (const r of held) {
    if (r.mode === "quota") await releaseQuota(db, r.variantId, r.qty)
    else await releaseStock(db, r.variantId, r.qty)
  }
  if (held.length > 0) {
    await db.insert(inventoryMovements).values(
      held.map((r) => ({
        variantId: r.variantId,
        delta: -r.qty,
        mode: r.mode,
        reason: "cancel" as const,
        refType: "order",
        refId: orderId,
        actorId,
      })),
    )
  }
}

/** Return inventory for a confirmed order being cancelled/refunded. */
async function returnSoldInventory(
  db: DbLike,
  orderId: string,
  sellingMode: "preorder" | "stocked",
  actorId: string,
) {
  const items = await db
    .select({ variantId: orderItems.variantId, qty: orderItems.qty })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId))
  for (const item of items) {
    if (sellingMode === "preorder") {
      await releaseQuota(db, item.variantId, item.qty)
    } else {
      // Sold stock comes back on the shelf.
      await db.execute(
        sql`UPDATE variants SET stock = stock + ${item.qty} WHERE id = ${item.variantId}`,
      )
    }
  }
  if (items.length > 0) {
    await db.insert(inventoryMovements).values(
      items.map((item) => ({
        variantId: item.variantId,
        delta: sellingMode === "preorder" ? -item.qty : item.qty,
        mode: sellingMode === "preorder" ? ("quota" as const) : ("stock" as const),
        reason: "cancel" as const,
        refType: "order",
        refId: orderId,
        actorId,
      })),
    )
  }
}

export interface ShipInput {
  orderId: string
  carrier: string
  trackingNumber: string
  trackingUrl?: string
  actorId: string
  now?: Date
}

export async function shipOrder(db: Db, input: ShipInput) {
  const now = input.now ?? new Date()
  return db.transaction(async (tx) => {
    const order = await getOrderById(tx, input.orderId)
    if (!order) throw new AppError("NOT_FOUND", "Order not found")
    assertTransition(order.status, "shipped", order.sellingMode)

    await tx
      .update(orders)
      .set({ ...stamped("shipped", now), shippedAt: now })
      .where(eq(orders.id, order.id))
    const inserted = await tx
      .insert(shipments)
      .values({
        orderId: order.id,
        carrier: input.carrier,
        trackingNumber: input.trackingNumber,
        trackingUrl: input.trackingUrl ?? null,
        status: "in_transit",
        shippedAt: now,
      })
      .returning()
    return { shipment: inserted[0] }
  })
}

export async function setAdminNote(db: Db, orderId: string, adminNote: string) {
  await db.update(orders).set({ adminNote }).where(eq(orders.id, orderId))
}

// ── Admin list ──────────────────────────────────────────────────────

export interface OrderListFilter {
  status?: OrderStatus
  q?: string
  from?: Date
  to?: Date
  page: number
  pageSize: number
}

export async function listOrders(db: DbLike, filter: OrderListFilter) {
  const conditions = []
  if (filter.status) conditions.push(eq(orders.status, filter.status))
  if (filter.from) conditions.push(gte(orders.createdAt, filter.from))
  if (filter.to) conditions.push(lte(orders.createdAt, filter.to))
  if (filter.q) {
    const like = `%${filter.q}%`
    conditions.push(
      or(ilike(orders.orderNumber, like), ilike(orders.email, like), ilike(orders.phone, like)),
    )
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined

  const [rows, totalRows] = await Promise.all([
    db
      .select()
      .from(orders)
      .where(where)
      .orderBy(desc(orders.createdAt))
      .limit(filter.pageSize)
      .offset((filter.page - 1) * filter.pageSize),
    db.select({ count: sql<number>`count(*)::int` }).from(orders).where(where),
  ])

  const ids = rows.map((r) => r.id)
  const itemCounts =
    ids.length > 0
      ? await db
          .select({
            orderId: orderItems.orderId,
            count: sql<number>`sum(${orderItems.qty})::int`,
          })
          .from(orderItems)
          .where(inArray(orderItems.orderId, ids))
          .groupBy(orderItems.orderId)
      : []
  const proofStatuses =
    ids.length > 0
      ? await db
          .select({
            orderId: payments.orderId,
            status: paymentProofs.status,
            uploadedAt: paymentProofs.uploadedAt,
          })
          .from(paymentProofs)
          .innerJoin(payments, eq(payments.id, paymentProofs.paymentId))
          .where(inArray(payments.orderId, ids))
          .orderBy(desc(paymentProofs.uploadedAt))
      : []

  const countByOrder = new Map(itemCounts.map((c) => [c.orderId, c.count]))
  const proofByOrder = new Map<string, "pending" | "approved" | "rejected">()
  for (const p of proofStatuses) {
    if (!proofByOrder.has(p.orderId)) proofByOrder.set(p.orderId, p.status)
  }

  return {
    rows: rows.map((r) => ({
      ...r,
      itemCount: countByOrder.get(r.id) ?? 0,
      proofStatus: proofByOrder.get(r.id) ?? null,
    })),
    total: totalRows[0]?.count ?? 0,
  }
}

/** Legal next statuses for the admin detail view's transition buttons. */
export function legalNextStatuses(status: OrderStatus, mode: "preorder" | "stocked") {
  return nextStatuses(status, mode)
}
