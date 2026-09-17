import { AppError } from "@arthen/core"
import { and, desc, eq, sql } from "drizzle-orm"
import type { Db, DbLike, DbTransaction } from "../client"
import { discountRedemptions, discounts } from "../schema"

/**
 * Promo codes: validation, and the redemption that follows it.
 *
 * The amount a code is worth is computed here rather than in `core` because it
 * needs the ledger — how many times the code has been used, and by whom. What
 * `core` owns is what the total *does* with that amount
 * (`calculateOrderTotal({ discount })`), which stays pure.
 */

export interface DiscountInput {
  code: string
  kind: "percentage" | "fixed" | "free_shipping"
  value: number
  minSubtotalMinor: number
  maxRedemptions: number | null
  maxPerCustomer: number | null
  startsAt: string | null
  endsAt: string | null
  isActive: boolean
  note: string | null
}

const normalise = (code: string): string => code.trim().toUpperCase()

export async function listDiscounts(db: DbLike) {
  return db.select().from(discounts).orderBy(desc(discounts.createdAt))
}

export async function upsertDiscount(db: Db, input: DiscountInput, id?: string) {
  const values = {
    code: normalise(input.code),
    kind: input.kind,
    value: input.value,
    minSubtotalMinor: input.minSubtotalMinor,
    maxRedemptions: input.maxRedemptions,
    maxPerCustomer: input.maxPerCustomer,
    startsAt: input.startsAt ? new Date(input.startsAt) : null,
    endsAt: input.endsAt ? new Date(input.endsAt) : null,
    isActive: input.isActive,
    note: input.note,
    updatedAt: new Date(),
  }
  const rows = id
    ? await db.update(discounts).set(values).where(eq(discounts.id, id)).returning()
    : await db.insert(discounts).values(values).returning()
  const row = rows[0]
  if (!row) throw new AppError("NOT_FOUND", "Discount not found")
  return row
}

export async function deleteDiscount(db: Db, id: string) {
  const rows = await db.delete(discounts).where(eq(discounts.id, id)).returning()
  return rows[0]
}

export interface DiscountQuote {
  discountId: string
  code: string
  /** What comes off this order, in minor units. Never more than the subtotal. */
  amountMinor: number
  /** Free-shipping codes zero the shipping line instead of the subtotal. */
  freeShipping: boolean
}

/**
 * Whether a code applies to this cart, and for how much.
 *
 * Every rejection is a plain VALIDATION_ERROR naming the reason — a shopper
 * who mistyped a code and a shopper whose code expired need different next
 * steps, and "invalid code" tells neither of them which they are.
 */
export async function quoteDiscount(
  db: DbLike,
  input: { code: string; subtotalMinor: number; shippingMinor: number; email?: string },
  now: Date = new Date(),
): Promise<DiscountQuote> {
  const code = normalise(input.code)
  const [row] = await db.select().from(discounts).where(eq(discounts.code, code)).limit(1)

  if (!row?.isActive) throw new AppError("VALIDATION_ERROR", "That code is not valid")
  if (row.startsAt && now < row.startsAt) {
    throw new AppError("VALIDATION_ERROR", "That code is not active yet")
  }
  if (row.endsAt && now >= row.endsAt) {
    throw new AppError("VALIDATION_ERROR", "That code has expired")
  }
  if (row.maxRedemptions !== null && row.redemptions >= row.maxRedemptions) {
    throw new AppError("VALIDATION_ERROR", "That code has been fully claimed")
  }
  if (input.subtotalMinor < row.minSubtotalMinor) {
    throw new AppError(
      "VALIDATION_ERROR",
      `That code needs a subtotal of at least ${Math.round(row.minSubtotalMinor / 100)}`,
    )
  }
  if (row.maxPerCustomer !== null && input.email) {
    const used = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(discountRedemptions)
      .where(
        and(eq(discountRedemptions.discountId, row.id), eq(discountRedemptions.email, input.email)),
      )
    if ((used[0]?.count ?? 0) >= row.maxPerCustomer) {
      throw new AppError("VALIDATION_ERROR", "You have already used that code")
    }
  }

  if (row.kind === "free_shipping") {
    return { discountId: row.id, code, amountMinor: input.shippingMinor, freeShipping: true }
  }
  const raw =
    row.kind === "percentage" ? Math.round((input.subtotalMinor * row.value) / 100) : row.value
  // A discount larger than the cart is a free order, not a negative one.
  return {
    discountId: row.id,
    code,
    amountMinor: Math.min(raw, input.subtotalMinor),
    freeShipping: false,
  }
}

/**
 * Records a use. Called inside the checkout transaction so the counter and the
 * order commit together — a redemption that outlived its order would slowly
 * exhaust a code nobody actually used.
 *
 * The counter update is conditional on the cap, so two simultaneous checkouts
 * cannot push a code past its limit: Postgres serialises the row, and the
 * loser sees zero rows updated.
 */
export async function redeemDiscount(
  tx: DbTransaction,
  input: { discountId: string; orderId: string; email: string; amountMinor: number },
): Promise<void> {
  const updated = await tx
    .update(discounts)
    .set({ redemptions: sql`${discounts.redemptions} + 1` })
    .where(
      and(
        eq(discounts.id, input.discountId),
        sql`${discounts.maxRedemptions} IS NULL OR ${discounts.redemptions} < ${discounts.maxRedemptions}`,
      ),
    )
    .returning({ id: discounts.id })

  if (updated.length === 0) {
    throw new AppError("VALIDATION_ERROR", "That code has been fully claimed")
  }
  await tx.insert(discountRedemptions).values(input)
}

/** Per-code usage for the admin list. */
export async function discountUsage(db: DbLike) {
  return db
    .select({
      discountId: discountRedemptions.discountId,
      uses: sql<number>`count(*)::int`,
      totalMinor: sql<number>`coalesce(sum(${discountRedemptions.amountMinor}), 0)::int`,
    })
    .from(discountRedemptions)
    .groupBy(discountRedemptions.discountId)
}
