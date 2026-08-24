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
  expired: [],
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

/** Legal next statuses, for rendering only-valid admin transition buttons. */
export function nextStatuses(from: OrderStatus, mode?: SellingMode): OrderStatus[] {
  return TRANSITIONS[from].filter((to) => canTransition(from, to, mode))
}
