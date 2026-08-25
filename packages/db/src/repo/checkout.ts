import type { ThaiAddress } from "@arthen/contracts"
import {
  AppError,
  bangkokDateKey,
  calculateOrderTotal,
  formatOrderNumber,
  type Money,
  money,
  type SellingMode,
} from "@arthen/core"
import { and, eq, inArray, or, sql } from "drizzle-orm"
import type { Db, DbLike } from "../client"
import {
  inventoryMovements,
  orderItems,
  orders,
  payments,
  productImages,
  products,
  reservations,
  variants,
} from "../schema"
import { claimQuota, nextOrderNumber, releaseExpiredReservations, reserveStock } from "../sql"

export interface CheckoutItemInput {
  variantId: string
  qty: number
}

export interface CreateOrderInput {
  items: CheckoutItemInput[]
  email: string
  phone: string
  lineId?: string
  shippingAddress: ThaiAddress
  heightCm?: number
  weightKg?: number
  note?: string
  ttlHours: number
  now?: Date
}

export interface CreatedOrder {
  orderId: string
  orderNumber: string
  payToken: string
  sellingMode: SellingMode
  total: Money
  expiresAt: Date
}

/**
 * How many unpaid orders one customer identity (email or phone) may hold at
 * once. Caps how much quota a single actor can tie up with spammed
 * "awaiting payment" orders — pay one, or wait for it to expire.
 */
export const OPEN_ORDERS_PER_CUSTOMER = 3

interface LoadedVariant {
  id: string
  sku: string
  size: string
  color: string | null
  priceMinor: number | null
  isActive: boolean
  productId: string
  productName: string
  productStatus: "draft" | "active" | "archived"
  productPriceMinor: number
  currency: string
  shippingMinor: number
  sellingMode: SellingMode
  preorderOpensAt: Date | null
  preorderClosesAt: Date | null
}

async function loadVariants(db: DbLike, ids: string[]): Promise<LoadedVariant[]> {
  return db
    .select({
      id: variants.id,
      sku: variants.sku,
      size: variants.size,
      color: variants.color,
      priceMinor: variants.priceMinor,
      isActive: variants.isActive,
      productId: products.id,
      productName: products.name,
      productStatus: products.status,
      productPriceMinor: products.priceMinor,
      currency: products.currency,
      shippingMinor: products.shippingMinor,
      sellingMode: products.sellingMode,
      preorderOpensAt: products.preorderOpensAt,
      preorderClosesAt: products.preorderClosesAt,
    })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .where(inArray(variants.id, ids))
}

function assertSellable(v: LoadedVariant, now: Date): void {
  if (!v.isActive || v.productStatus !== "active") {
    throw new AppError("SELLING_CLOSED", `"${v.productName}" is not available right now`, {
      sku: v.sku,
    })
  }
  if (v.sellingMode === "preorder") {
    if (v.preorderOpensAt && now < v.preorderOpensAt) {
      throw new AppError("SELLING_CLOSED", "Pre-order has not opened yet", { sku: v.sku })
    }
    if (v.preorderClosesAt && now > v.preorderClosesAt) {
      throw new AppError("SELLING_CLOSED", "Pre-order is closed", { sku: v.sku })
    }
  }
}

export interface PricedLine {
  variant: LoadedVariant
  qty: number
  unitPrice: Money
  lineTotal: Money
}

/** Shared by quote + checkout: loads, validates, and prices the cart server-side. */
export async function priceCart(
  db: DbLike,
  items: CheckoutItemInput[],
  now: Date,
): Promise<{
  lines: PricedLine[]
  sellingMode: SellingMode
  currency: string
  totals: ReturnType<typeof calculateOrderTotal>
}> {
  const ids = items.map((i) => i.variantId)
  if (new Set(ids).size !== ids.length) {
    throw new AppError("VALIDATION_ERROR", "Duplicate items in cart — merge quantities first")
  }
  const loaded = await loadVariants(db, ids)
  const byId = new Map(loaded.map((v) => [v.id, v]))

  const lines: PricedLine[] = items.map((item) => {
    const variant = byId.get(item.variantId)
    if (!variant) throw new AppError("NOT_FOUND", "One of the items no longer exists")
    assertSellable(variant, now)
    const unitPrice = money(variant.priceMinor ?? variant.productPriceMinor, variant.currency)
    return {
      variant,
      qty: item.qty,
      unitPrice,
      lineTotal: money(unitPrice.amountMinor * item.qty, unitPrice.currency),
    }
  })

  const currencies = new Set(lines.map((l) => l.unitPrice.currency))
  if (currencies.size > 1) {
    throw new AppError("VALIDATION_ERROR", "All items must share one currency")
  }
  const modes = new Set(lines.map((l) => l.variant.sellingMode))
  if (modes.size > 1) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Pre-order and in-stock items cannot be combined in one order",
    )
  }
  const first = lines[0]
  if (!first) throw new AppError("VALIDATION_ERROR", "Cart is empty")

  const currency = first.unitPrice.currency
  const sellingMode = first.variant.sellingMode
  // Flat per-order shipping: the highest of the products in the cart.
  const shippingMinor = Math.max(...lines.map((l) => l.variant.shippingMinor))
  const totals = calculateOrderTotal({
    items: lines.map((l) => ({ unitPrice: l.unitPrice, qty: l.qty })),
    shipping: money(shippingMinor, currency),
  })
  return { lines, sellingMode, currency, totals }
}

/** Picks the snapshot image for a line: colourway-specific first, else primary. */
async function snapshotImageKeys(
  db: DbLike,
  lines: PricedLine[],
): Promise<Map<string, string | null>> {
  const productIds = [...new Set(lines.map((l) => l.variant.productId))]
  const images = await db
    .select({
      productId: productImages.productId,
      r2Key: productImages.r2Key,
      variantColor: productImages.variantColor,
      sortOrder: productImages.sortOrder,
    })
    .from(productImages)
    .where(inArray(productImages.productId, productIds))
    .orderBy(productImages.sortOrder)
  const byVariant = new Map<string, string | null>()
  for (const line of lines) {
    const candidates = images.filter((i) => i.productId === line.variant.productId)
    const colourMatch = line.variant.color
      ? candidates.find((i) => i.variantColor === line.variant.color)
      : undefined
    const generic = candidates.find((i) => i.variantColor === null)
    byVariant.set(line.variant.id, (colourMatch ?? generic ?? candidates[0])?.r2Key ?? null)
  }
  return byVariant
}

/**
 * The checkout transaction (spec §7 step 5): order number → reserve per item
 * (rolling back everything on the first failure) → orders + snapshots +
 * reservations + movements. Payment intent creation happens after commit.
 */
export async function createOrder(db: Db, input: CreateOrderInput): Promise<CreatedOrder> {
  const now = input.now ?? new Date()
  const expiresAt = new Date(now.getTime() + input.ttlHours * 3_600_000)

  return db.transaction(async (tx) => {
    const { lines, sellingMode, currency, totals } = await priceCart(tx, input.items, now)

    // Inventory-hold protection: a customer identity may only keep a few
    // unpaid orders alive at once.
    const open = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .where(
        and(
          inArray(orders.status, ["pending_payment", "payment_submitted"]),
          or(eq(orders.email, input.email.toLowerCase()), eq(orders.phone, input.phone)),
        ),
      )
    if ((open[0]?.count ?? 0) >= OPEN_ORDERS_PER_CUSTOMER) {
      throw new AppError(
        "RATE_LIMITED",
        `You already have ${OPEN_ORDERS_PER_CUSTOMER} unpaid orders — complete payment on one, or let it expire, before ordering again`,
      )
    }

    const seq = await nextOrderNumber(tx, bangkokDateKey(now))
    const orderNumber = formatOrderNumber(seq, now)
    const payToken = crypto.randomUUID().replace(/-/g, "")

    for (const line of lines) {
      const ok =
        sellingMode === "preorder"
          ? await claimQuota(tx, line.variant.id, line.qty)
          : await reserveStock(tx, line.variant.id, line.qty)
      if (!ok) {
        // Transaction rollback returns every prior claim in this loop.
        throw new AppError(
          "OUT_OF_STOCK",
          `Size ${line.variant.size} sold out while you were checking out`,
          { sku: line.variant.sku },
        )
      }
    }

    const inserted = await tx
      .insert(orders)
      .values({
        orderNumber,
        payToken,
        email: input.email.toLowerCase(),
        phone: input.phone,
        lineId: input.lineId ?? null,
        status: "pending_payment",
        sellingMode,
        currency,
        subtotalMinor: totals.subtotal.amountMinor,
        shippingMinor: totals.shipping.amountMinor,
        discountMinor: totals.discount.amountMinor,
        totalMinor: totals.total.amountMinor,
        shippingAddress: input.shippingAddress,
        customerHeightCm: input.heightCm ?? null,
        customerWeightKg: input.weightKg ?? null,
        note: input.note ?? null,
        expiresAt,
        createdAt: now,
      })
      .returning({ id: orders.id })
    const orderRow = inserted[0]
    if (!orderRow) throw new AppError("INTERNAL", "Order insert returned no row")

    const imageKeys = await snapshotImageKeys(tx, lines)
    await tx.insert(orderItems).values(
      lines.map((line) => ({
        orderId: orderRow.id,
        variantId: line.variant.id,
        skuSnapshot: line.variant.sku,
        productNameSnapshot: line.variant.productName,
        sizeSnapshot: line.variant.size,
        colorSnapshot: line.variant.color,
        imageR2KeySnapshot: imageKeys.get(line.variant.id) ?? null,
        unitPriceMinor: line.unitPrice.amountMinor,
        qty: line.qty,
      })),
    )

    const mode = sellingMode === "preorder" ? ("quota" as const) : ("stock" as const)
    await tx.insert(reservations).values(
      lines.map((line) => ({
        orderId: orderRow.id,
        variantId: line.variant.id,
        qty: line.qty,
        mode,
        expiresAt,
      })),
    )

    await tx.insert(inventoryMovements).values(
      lines.map((line) => ({
        variantId: line.variant.id,
        delta: line.qty,
        mode,
        reason: "claim" as const,
        refType: "order",
        refId: orderRow.id,
      })),
    )

    return {
      orderId: orderRow.id,
      orderNumber,
      payToken,
      sellingMode,
      total: totals.total,
      expiresAt,
    }
  })
}

export interface ExpiryRun {
  releasedReservations: number
  expiredOrders: number
}

/**
 * Cron every 5 minutes. Safe to run repeatedly: the SQL function flips
 * `released` in the same statement that selects, so a second run is a no-op.
 */
export async function expireDueOrders(db: Db, now: Date = new Date()): Promise<ExpiryRun> {
  return db.transaction(async (tx) => {
    const released = await releaseExpiredReservations(tx, now)
    if (released.length === 0) return { releasedReservations: 0, expiredOrders: 0 }

    await tx.insert(inventoryMovements).values(
      released.map((r) => ({
        variantId: r.variantId,
        delta: -r.qty,
        mode: r.mode,
        reason: "release" as const,
        refType: "reservation",
        refId: r.reservationId,
      })),
    )

    const orderIds = [...new Set(released.map((r) => r.orderId))]
    const expired = await tx
      .update(orders)
      .set({ status: "expired" })
      .where(and(inArray(orders.id, orderIds), eq(orders.status, "pending_payment")))
      .returning({ id: orders.id })

    if (expired.length > 0) {
      await tx
        .update(payments)
        .set({ status: "expired", updatedAt: now })
        .where(
          and(
            inArray(
              payments.orderId,
              expired.map((o) => o.id),
            ),
            inArray(payments.status, ["pending", "submitted"]),
          ),
        )
    }

    return { releasedReservations: released.length, expiredOrders: expired.length }
  })
}

/** Orders that will expire within the given window (daily summary). */
export async function countExpiringSoon(
  db: DbLike,
  now: Date,
  withinHours: number,
): Promise<number> {
  const until = new Date(now.getTime() + withinHours * 3_600_000)
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(orders)
    .where(
      and(
        eq(orders.status, "pending_payment"),
        sql`${orders.expiresAt} IS NOT NULL AND ${orders.expiresAt} BETWEEN ${now} AND ${until}`,
      ),
    )
  return rows[0]?.count ?? 0
}
