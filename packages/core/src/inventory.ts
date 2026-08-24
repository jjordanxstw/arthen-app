/**
 * Stocked-mode rules. Unused at launch but complete, so switching a product
 * from preorder to stocked is a data change, not a code change.
 */
import { availableQuota } from "./quota"

export type SellingMode = "preorder" | "stocked"

export interface StockCounts {
  stock: number
  reserved: number
}

export const availableStock = (v: StockCounts): number => Math.max(0, v.stock - v.reserved)

export interface VariantAvailability {
  /** null = unlimited pre-order quota */
  quota: number | null
  claimed: number
  stock: number
  reserved: number
}

export function canFulfil(mode: SellingMode, v: VariantAvailability, qty: number): boolean {
  if (!Number.isSafeInteger(qty) || qty <= 0) return false
  if (mode === "preorder") {
    if (v.quota === null) return true
    return availableQuota({ quota: v.quota, claimed: v.claimed }) >= qty
  }
  return availableStock(v) >= qty
}

/** Units a buyer can still take right now, for "only N left" UI and validation. */
export function availableUnits(mode: SellingMode, v: VariantAvailability): number | null {
  if (mode === "preorder") {
    return v.quota === null ? null : availableQuota({ quota: v.quota, claimed: v.claimed })
  }
  return availableStock(v)
}
