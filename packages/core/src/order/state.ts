import { AppError } from "../errors"
import type { SellingMode } from "../inventory"

export const ORDER_STATUSES = [
  "draft",
  "pending_payment",
  "payment_submitted",
  "confirmed",
  "in_production",
  "packing",
  "shipped",
  "delivered",
  "expired",
  "cancelled",
  "refunded",
] as const

export type OrderStatus = (typeof ORDER_STATUSES)[number]

const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  draft: ["pending_payment"],
  pending_payment: ["payment_submitted", "expired", "cancelled"],
  payment_submitted: ["confirmed", "pending_payment"], // back on proof rejection
  confirmed: ["in_production", "packing", "refunded", "cancelled"],
  in_production: ["packing", "refunded"],
  packing: ["shipped"],
  shipped: ["delivered"],
  delivered: [],
  // A transfer that arrived after the pay window closed. Only
  // confirmLatePayment takes this edge, because it has to win the stock back first.
  expired: ["confirmed"],
  cancelled: [],
  refunded: [],
}

export function canTransition(from: OrderStatus, to: OrderStatus, mode?: SellingMode): boolean {
  if (!TRANSITIONS[from].includes(to)) return false
  // in_production is a pre-order stage; stocked orders go confirmed → packing.
  if (to === "in_production" && mode === "stocked") return false
  return true
}

export function assertTransition(from: OrderStatus, to: OrderStatus, mode?: SellingMode): void {
  if (!canTransition(from, to, mode)) {
    throw new AppError("INVALID_TRANSITION", `Order cannot move from "${from}" to "${to}"`, {
      from,
      to,
    })
  }
}

/** Statuses from which an order can still become confirmed (used by expiry logic). */
export const OPEN_STATUSES: readonly OrderStatus[] = ["pending_payment", "payment_submitted"]

/** Legal next statuses, whichever code path takes them. */
export function nextStatuses(from: OrderStatus, mode?: SellingMode): OrderStatus[] {
  return TRANSITIONS[from].filter((to) => canTransition(from, to, mode))
}

/**
 * Statuses that only a dedicated flow may move an order into, never the
 * generic admin transition. Each of these moves money or inventory on the way in:
 * - payment_submitted: needs a slip (submitProof) or a recorded transfer (markOrderPaid)
 * - pending_payment: a rejection, which resets the hold and counts toward the limit
 * - confirmed: consumes the reservation and sells the stock (approve, mark paid, late confirm)
 * Letting a bare status change reach them would confirm an order whose stock
 * was never taken.
 */
export const DEDICATED_FLOW_TARGETS: readonly OrderStatus[] = [
  "pending_payment",
  "payment_submitted",
  "confirmed",
]

/** What the generic admin transition may do: legal, and not owned by a dedicated flow. */
export function canTransitionManually(
  from: OrderStatus,
  to: OrderStatus,
  mode?: SellingMode,
): boolean {
  return canTransition(from, to, mode) && !DEDICATED_FLOW_TARGETS.includes(to)
}

export function assertManualTransition(from: OrderStatus, to: OrderStatus, mode?: SellingMode) {
  assertTransition(from, to, mode)
  if (DEDICATED_FLOW_TARGETS.includes(to)) {
    throw new AppError(
      "INVALID_TRANSITION",
      `Use the payment actions to move an order to "${to}", not a status change`,
      { from, to },
    )
  }
}

/** Next statuses the generic transition may offer. */
export function manualNextStatuses(from: OrderStatus, mode?: SellingMode): OrderStatus[] {
  return TRANSITIONS[from].filter((to) => canTransitionManually(from, to, mode))
}

/**
 * The second rejected slip on one order cancels it. One retry covers an
 * honest wrong screenshot. Without a cap, a run of junk uploads would hold the
 * stock for as long as anyone cared to keep uploading.
 */
export const PROOF_REJECTION_LIMIT = 2

/**
 * The status a customer should see right now. The expiry cron runs every five
 * minutes, so an order can sit in pending_payment for a few minutes after its window
 * closed. Every customer-facing read and write goes through this, so the
 * window closes on the second it says, whenever the cron next runs.
 */
export function effectiveStatus(
  order: { status: OrderStatus; expiresAt: Date | null },
  now: Date = new Date(),
): OrderStatus {
  if (order.status === "pending_payment" && order.expiresAt && order.expiresAt <= now) {
    return "expired"
  }
  return order.status
}
