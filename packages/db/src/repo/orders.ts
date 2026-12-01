import {
  AppError,
  assertManualTransition,
  assertTransition,
  effectiveStatus,
  manualNextStatuses,
  type OrderStatus,
  PROOF_REJECTION_LIMIT,
} from "@arthen/core"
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
import { claimQuota, confirmReservation, releaseQuota, releaseStock, reserveStock } from "../sql"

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
    // effectiveStatus, not the column: the pay window closes on time even if
    // the expiry cron has not run yet.
    const status = effectiveStatus(order, now)
    if (status === "expired" || status === "cancelled") {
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

    const reviewed = await tx
      .update(paymentProofs)
      .set({ status: "approved", reviewedAt: now, reviewedBy: input.reviewerId })
      .where(and(eq(paymentProofs.id, proof.id), eq(paymentProofs.status, "pending")))
      .returning({ id: paymentProofs.id })
    if (reviewed.length === 0) {
      throw new AppError("INVALID_TRANSITION", "This slip was reviewed in another tab — reload")
    }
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
  /** How long the customer gets to upload a correct slip before the hold expires. */
  reuploadMinutes: number
}

type OrderRow = NonNullable<Awaited<ReturnType<typeof getOrderById>>>

export type RejectResult =
  /** Back to pending_payment with a fresh, short upload window. */
  | { outcome: "retry"; order: OrderRow; newExpiry: Date }
  /** The rejection limit was reached: order cancelled, stock released. */
  | { outcome: "cancelled"; order: OrderRow }

/** Slips already rejected on a payment (the one being reviewed not included). */
export async function countRejectedProofs(db: DbLike, paymentId: string): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(paymentProofs)
    .where(and(eq(paymentProofs.paymentId, paymentId), eq(paymentProofs.status, "rejected")))
  return rows[0]?.count ?? 0
}

/**
 * Reject the pending slip.
 *
 * Below the limit the customer gets `reuploadMinutes` to upload a correct one.
 * The PROOF_REJECTION_LIMIT-th rejection cancels the order and releases its
 * stock, so a run of junk uploads cannot hold inventory indefinitely.
 *
 * Every write is conditional on the state that was read. Approve and reject
 * racing from two tabs is the case: whichever commits second finds nothing to
 * change and fails, instead of overwriting a confirmed order.
 */
export async function rejectProof(db: Db, input: RejectInput): Promise<RejectResult> {
  const now = input.now ?? new Date()
  return db.transaction(async (tx) => {
    const order = await getOrderById(tx, input.orderId)
    if (!order) throw new AppError("NOT_FOUND", "Order not found")
    assertTransition(order.status, "pending_payment")

    const payment = await getLatestPayment(tx, order.id)
    const proof = payment ? await getLatestProof(tx, payment.id) : null
    if (!payment || !proof || proof.status !== "pending") {
      throw new AppError("VALIDATION_ERROR", "No pending payment slip to reject")
    }

    const reviewed = await tx
      .update(paymentProofs)
      .set({
        status: "rejected",
        rejectReason: input.reason,
        reviewedAt: now,
        reviewedBy: input.reviewerId,
      })
      .where(and(eq(paymentProofs.id, proof.id), eq(paymentProofs.status, "pending")))
      .returning({ id: paymentProofs.id })
    if (reviewed.length === 0) {
      throw new AppError("INVALID_TRANSITION", "This slip was reviewed in another tab — reload")
    }

    const rejections = await countRejectedProofs(tx, payment.id) // includes this one now
    if (rejections >= PROOF_REJECTION_LIMIT) {
      // payment_submitted → pending_payment → cancelled: both hops are legal,
      // asserted in turn, and the row moves once (as markOrderPaidManually does).
      assertTransition("pending_payment", "cancelled")
      const moved = await tx
        .update(orders)
        .set({ ...stamped("cancelled", now), cancelledAt: now })
        .where(and(eq(orders.id, order.id), eq(orders.status, "payment_submitted")))
        .returning({ id: orders.id })
      if (moved.length === 0) {
        throw new AppError("INVALID_TRANSITION", "Order changed while reviewing — reload and retry")
      }
      await tx
        .update(payments)
        .set({ status: "failed", updatedAt: now })
        .where(eq(payments.id, payment.id))
      await releaseHold(tx, order.id, input.reviewerId, now)
      return { outcome: "cancelled", order: { ...order, status: "cancelled" } }
    }

    const newExpiry = new Date(now.getTime() + input.reuploadMinutes * 60_000)
    const moved = await tx
      .update(orders)
      .set({ ...stamped("pending_payment", now), expiresAt: newExpiry })
      .where(and(eq(orders.id, order.id), eq(orders.status, "payment_submitted")))
      .returning({ id: orders.id })
    if (moved.length === 0) {
      throw new AppError("INVALID_TRANSITION", "Order changed while reviewing — reload and retry")
    }
    await tx
      .update(payments)
      .set({ status: "pending", updatedAt: now })
      .where(eq(payments.id, payment.id))
    await tx
      .update(reservations)
      .set({ expiresAt: newExpiry })
      .where(and(eq(reservations.orderId, order.id), eq(reservations.released, false)))

    return {
      outcome: "retry",
      order: { ...order, status: "pending_payment", expiresAt: newExpiry },
      newExpiry,
    }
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
  input: {
    orderId: string
    actorId: string
    /** What the bank showed ("SCB 14:32 ฿890 from SOMCHAI"). Optional only for
     *  admin-keyed orders marked paid at creation. */
    reference?: string
    now?: Date
  },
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
      .set({ status: "succeeded", manualReference: input.reference ?? null, updatedAt: now })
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

/**
 * A transfer that arrived after the pay window closed, typically from a QR
 * the customer saved. The order expired and its stock went back on sale, so it
 * has to be won back before the order can be confirmed. That goes through the
 * same SQL functions checkout uses, so a size that sold out since cannot be
 * oversold: the whole transaction rolls back and the owner refunds instead.
 */
export async function confirmLatePayment(
  db: Db,
  input: { orderId: string; actorId: string; reference: string; now?: Date },
) {
  const now = input.now ?? new Date()
  return db.transaction(async (tx) => {
    const order = await getOrderById(tx, input.orderId)
    if (!order) throw new AppError("NOT_FOUND", "Order not found")
    if (order.status !== "expired") {
      throw new AppError("INVALID_TRANSITION", "Only an expired order can take a late payment")
    }
    assertTransition("expired", "confirmed", order.sellingMode)

    const items = await getOrderItems(tx, order.id)
    const mode = order.sellingMode === "preorder" ? ("quota" as const) : ("stock" as const)
    for (const item of items) {
      const ok =
        mode === "quota"
          ? await claimQuota(tx, item.variantId, item.qty)
          : await reserveStock(tx, item.variantId, item.qty)
      if (!ok) {
        throw new AppError(
          "OUT_OF_STOCK",
          `Size ${item.sizeSnapshot} has sold out since this order expired — refund the transfer instead`,
          { sku: item.skuSnapshot },
        )
      }
    }

    const moved = await tx
      .update(orders)
      .set({ ...stamped("confirmed", now), confirmedAt: now })
      .where(and(eq(orders.id, order.id), eq(orders.status, "expired")))
      .returning({ id: orders.id })
    if (moved.length === 0) {
      throw new AppError("INVALID_TRANSITION", "Order changed underneath you — reload and retry")
    }

    // A hold that is consumed in the same breath: written so confirm_reservation
    // turns reserved stock into sold stock exactly as an approved slip would.
    await tx.insert(reservations).values(
      items.map((item) => ({
        orderId: order.id,
        variantId: item.variantId,
        qty: item.qty,
        mode,
        expiresAt: now,
      })),
    )
    await tx.insert(inventoryMovements).values(
      items.map((item) => ({
        variantId: item.variantId,
        delta: item.qty,
        mode,
        reason: "claim" as const,
        refType: "order",
        refId: order.id,
        actorId: input.actorId,
      })),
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

    const payment = await getLatestPayment(tx, order.id)
    if (payment) {
      await tx
        .update(payments)
        .set({ status: "succeeded", manualReference: input.reference, updatedAt: now })
        .where(eq(payments.id, payment.id))
    }
    return { order: { ...order, status: "confirmed" as OrderStatus } }
  })
}

// ── Payments ledger (reconciliation) ────────────────────────────────

export type PaymentLedgerState = "review" | "waiting" | "paid" | "expired" | "cancelled"

export interface PaymentLedgerFilter {
  /** Exact amount in satang; matches what was owed or what the slip declared. */
  amountMinor?: number
  /** Window on the moment money most likely moved (see activityAt). */
  from?: Date
  to?: Date
  state?: PaymentLedgerState
  page: number
  pageSize: number
}

export interface PaymentLedgerRow {
  paymentId: string
  orderId: string
  orderNumber: string
  orderStatus: OrderStatus
  paymentStatus: string
  amountMinor: number
  currency: string
  recipient: string
  email: string
  phone: string
  orderCreatedAt: Date
  proofStatus: "pending" | "approved" | "rejected" | null
  proofUploadedAt: Date | null
  paidAtDeclared: Date | null
  declaredAmountMinor: number | null
  rejections: number
  manualReference: string | null
  /** Best guess at when the transfer happened: the time the customer says
   *  they paid, else when the slip came in, else when the order was placed. */
  activityAt: Date
}

const LEDGER_STATE_SQL: Record<PaymentLedgerState, ReturnType<typeof sql>> = {
  review: sql`o.status = 'payment_submitted'`,
  waiting: sql`o.status = 'pending_payment'`,
  paid: sql`p.status = 'succeeded'`,
  expired: sql`o.status = 'expired'`,
  cancelled: sql`o.status = 'cancelled' AND p.status <> 'succeeded'`,
}

/**
 * Every payment with what the owner needs to match it against a bank
 * notification: the amount, the time, and the name on the order. Newest
 * activity first.
 */
export async function listPaymentLedger(
  db: DbLike,
  filter: PaymentLedgerFilter,
): Promise<{ rows: PaymentLedgerRow[]; total: number }> {
  const conditions = [sql`TRUE`]
  if (filter.amountMinor !== undefined) {
    conditions.push(
      sql`(p.amount_minor = ${filter.amountMinor} OR lp.declared_amount_minor = ${filter.amountMinor})`,
    )
  }
  const activity = sql`COALESCE(lp.paid_at_declared, lp.uploaded_at, o.created_at)`
  if (filter.from) conditions.push(sql`${activity} >= ${filter.from.toISOString()}::timestamptz`)
  if (filter.to) conditions.push(sql`${activity} <= ${filter.to.toISOString()}::timestamptz`)
  if (filter.state) conditions.push(LEDGER_STATE_SQL[filter.state])
  const where = sql.join(conditions, sql` AND `)

  const base = sql`
    FROM payments p
    JOIN orders o ON o.id = p.order_id
    LEFT JOIN LATERAL (
      SELECT pp.status, pp.uploaded_at, pp.paid_at_declared, pp.declared_amount_minor
      FROM payment_proofs pp
      WHERE pp.payment_id = p.id
      ORDER BY pp.uploaded_at DESC
      LIMIT 1
    ) lp ON TRUE
    WHERE ${where}`

  const [countRows, rows] = await Promise.all([
    db.execute<{ total: number }>(sql`SELECT count(*)::int AS total ${base}`),
    db.execute<{
      payment_id: string
      order_id: string
      order_number: string
      order_status: OrderStatus
      payment_status: string
      amount_minor: number
      currency: string
      recipient: string | null
      email: string
      phone: string
      order_created_at: string
      proof_status: PaymentLedgerRow["proofStatus"]
      proof_uploaded_at: string | null
      paid_at_declared: string | null
      declared_amount_minor: number | null
      rejections: number
      manual_reference: string | null
      activity_at: string
    }>(sql`
      SELECT
        p.id AS payment_id, o.id AS order_id, o.order_number, o.status AS order_status,
        p.status AS payment_status, p.amount_minor, p.currency,
        o.shipping_address->>'recipient' AS recipient, o.email, o.phone,
        o.created_at AS order_created_at,
        lp.status AS proof_status, lp.uploaded_at AS proof_uploaded_at,
        lp.paid_at_declared, lp.declared_amount_minor,
        (SELECT count(*)::int FROM payment_proofs r
          WHERE r.payment_id = p.id AND r.status = 'rejected') AS rejections,
        p.manual_reference,
        ${activity} AS activity_at
      ${base}
      ORDER BY activity_at DESC
      LIMIT ${filter.pageSize} OFFSET ${(filter.page - 1) * filter.pageSize}`),
  ])

  const date = (v: string | null) => (v === null ? null : new Date(v))
  return {
    total: countRows[0]?.total ?? 0,
    rows: rows.map((r) => ({
      paymentId: r.payment_id,
      orderId: r.order_id,
      orderNumber: r.order_number,
      orderStatus: r.order_status,
      paymentStatus: r.payment_status,
      amountMinor: r.amount_minor,
      currency: r.currency,
      recipient: r.recipient ?? "",
      email: r.email,
      phone: r.phone,
      orderCreatedAt: new Date(r.order_created_at),
      proofStatus: r.proof_status,
      proofUploadedAt: date(r.proof_uploaded_at),
      paidAtDeclared: date(r.paid_at_declared),
      declaredAmountMinor: r.declared_amount_minor,
      rejections: r.rejections,
      manualReference: r.manual_reference,
      activityAt: new Date(r.activity_at),
    })),
  }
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
    assertManualTransition(from, input.to, order.sellingMode)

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
/** The buttons the generic status change may offer; payment moves have their own actions. */
export function legalNextStatuses(status: OrderStatus, mode: "preorder" | "stocked") {
  return manualNextStatuses(status, mode)
}
