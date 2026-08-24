import { sql } from "drizzle-orm"
import type { DbLike } from "./client"

/**
 * Typed wrappers over the handwritten SQL functions (migrations/0001).
 * These are the ONLY code paths that mutate claimed/reserved/stock counters.
 */

type BoolRow = { ok: boolean }

export async function claimQuota(db: DbLike, variantId: string, qty: number): Promise<boolean> {
  const rows = await db.execute<BoolRow>(sql`SELECT claim_quota(${variantId}, ${qty}) AS ok`)
  return rows[0]?.ok === true
}

export async function releaseQuota(db: DbLike, variantId: string, qty: number): Promise<boolean> {
  const rows = await db.execute<BoolRow>(sql`SELECT release_quota(${variantId}, ${qty}) AS ok`)
  return rows[0]?.ok === true
}

export async function reserveStock(db: DbLike, variantId: string, qty: number): Promise<boolean> {
  const rows = await db.execute<BoolRow>(sql`SELECT reserve_stock(${variantId}, ${qty}) AS ok`)
  return rows[0]?.ok === true
}

export async function releaseStock(db: DbLike, variantId: string, qty: number): Promise<boolean> {
  const rows = await db.execute<BoolRow>(sql`SELECT release_stock(${variantId}, ${qty}) AS ok`)
  return rows[0]?.ok === true
}

export interface ConsumedReservation {
  variantId: string
  qty: number
  mode: "quota" | "stock"
}

export async function confirmReservation(
  db: DbLike,
  orderId: string,
): Promise<ConsumedReservation[]> {
  const rows = await db.execute<{ variant_id: string; qty: number; mode: "quota" | "stock" }>(
    sql`SELECT variant_id, qty, mode FROM confirm_reservation(${orderId})`,
  )
  return rows.map((r) => ({ variantId: r.variant_id, qty: r.qty, mode: r.mode }))
}

export interface ReleasedReservation extends ConsumedReservation {
  reservationId: string
  orderId: string
}

export async function releaseExpiredReservations(
  db: DbLike,
  now: Date,
): Promise<ReleasedReservation[]> {
  const rows = await db.execute<{
    reservation_id: string
    order_id: string
    variant_id: string
    qty: number
    mode: "quota" | "stock"
  }>(
    sql`SELECT reservation_id, order_id, variant_id, qty, mode FROM release_expired_reservations(${now.toISOString()}::timestamptz)`,
  )
  return rows.map((r) => ({
    reservationId: r.reservation_id,
    orderId: r.order_id,
    variantId: r.variant_id,
    qty: r.qty,
    mode: r.mode,
  }))
}

export async function nextOrderNumber(db: DbLike, dateKey: string): Promise<number> {
  const rows = await db.execute<{ next_order_number: number }>(
    sql`SELECT next_order_number(${dateKey})`,
  )
  const seq = rows[0]?.next_order_number
  if (typeof seq !== "number") throw new Error("next_order_number returned no value")
  return seq
}
