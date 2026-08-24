import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { schema } from "../src/index"
import { expireDueOrders } from "../src/repo/checkout"
import { claimQuota } from "../src/sql"
import { dbAvailable, insertVariant, setupTestDb, type TestDb } from "./helpers"

const available = await dbAvailable()

describe.runIf(available)("expiry of unpaid reservations", () => {
  let t: TestDb

  beforeAll(async () => {
    t = await setupTestDb(20)
  })
  afterAll(async () => {
    await t.close()
  })

  async function seedOrder(input: {
    variantId: string
    qty: number
    status: "pending_payment" | "payment_submitted"
    expiresAt: Date
  }): Promise<string> {
    const rows = await t.db
      .insert(schema.orders)
      .values({
        orderNumber: `PO-260101-${String(Math.floor(Math.random() * 9000) + 1000)}`,
        email: "x@example.com",
        phone: "0812345678",
        status: input.status,
        sellingMode: "preorder",
        subtotalMinor: 100000,
        shippingMinor: 5000,
        totalMinor: 105000,
        shippingAddress: {
          recipient: "T",
          phone: "0812345678",
          line1: "1",
          subdistrict: "s",
          district: "d",
          province: "p",
          postalCode: "10110",
        },
        expiresAt: input.expiresAt,
      })
      .returning({ id: schema.orders.id })
    const orderId = rows[0]?.id
    if (!orderId) throw new Error("order fixture failed")
    await claimQuota(t.db, input.variantId, input.qty)
    await t.db.insert(schema.reservations).values({
      orderId,
      variantId: input.variantId,
      qty: input.qty,
      mode: "quota",
      expiresAt: input.expiresAt,
    })
    return orderId
  }

  it("releases the exact quantity, expires the order, and is idempotent", async () => {
    const { variantId } = await insertVariant(t.db, { quota: 10 })
    const past = new Date(Date.now() - 60_000)
    const orderId = await seedOrder({
      variantId,
      qty: 3,
      status: "pending_payment",
      expiresAt: past,
    })

    const claimedBefore = await claimed(variantId)
    expect(claimedBefore).toBe(3)

    const first = await expireDueOrders(t.db)
    expect(first.releasedReservations).toBe(1)
    expect(first.expiredOrders).toBe(1)
    expect(await claimed(variantId)).toBe(0)

    const orderRows = await t.db
      .select({ status: schema.orders.status })
      .from(schema.orders)
      .where(eq(schema.orders.id, orderId))
    expect(orderRows[0]?.status).toBe("expired")

    // Running it again must never double-release.
    const second = await expireDueOrders(t.db)
    expect(second.releasedReservations).toBe(0)
    expect(second.expiredOrders).toBe(0)
    expect(await claimed(variantId)).toBe(0)

    const movements = await t.db
      .select()
      .from(schema.inventoryMovements)
      .where(eq(schema.inventoryMovements.variantId, variantId))
    const releases = movements.filter((m) => m.reason === "release")
    expect(releases).toHaveLength(1)
    expect(releases[0]?.delta).toBe(-3)
  })

  it("leaves orders under slip review (payment_submitted) untouched", async () => {
    const { variantId } = await insertVariant(t.db, { quota: 10 })
    const past = new Date(Date.now() - 60_000)
    const orderId = await seedOrder({
      variantId,
      qty: 2,
      status: "payment_submitted",
      expiresAt: past,
    })

    const run = await expireDueOrders(t.db)
    expect(run.releasedReservations).toBe(0)
    expect(await claimed(variantId)).toBe(2)

    const orderRows = await t.db
      .select({ status: schema.orders.status })
      .from(schema.orders)
      .where(eq(schema.orders.id, orderId))
    expect(orderRows[0]?.status).toBe("payment_submitted")
  })

  it("does not touch unexpired reservations", async () => {
    const { variantId } = await insertVariant(t.db, { quota: 10 })
    const future = new Date(Date.now() + 3_600_000)
    await seedOrder({ variantId, qty: 1, status: "pending_payment", expiresAt: future })
    const run = await expireDueOrders(t.db)
    expect(run.releasedReservations).toBe(0)
    expect(await claimed(variantId)).toBe(1)
  })

  async function claimed(variantId: string): Promise<number> {
    const rows = await t.db
      .select({ claimed: schema.variants.claimed })
      .from(schema.variants)
      .where(eq(schema.variants.id, variantId))
    return rows[0]?.claimed ?? -1
  }
})
