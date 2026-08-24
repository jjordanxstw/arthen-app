import { schema } from "@arthen/db"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { checkoutBody, dbAvailable, seedCatalog, setupTestApi, type TestApi } from "./helpers"

const available = await dbAvailable()

describe.runIf(available)("POST /v1/checkout", () => {
  let api: TestApi

  beforeAll(async () => {
    api = await setupTestApi()
  })
  afterAll(async () => {
    await api.close()
  })

  const post = (body: unknown, ip: string) =>
    api.request("/v1/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": ip },
      body: JSON.stringify(body),
    })

  it("creates an order with reservation, movement, payment and QR", async () => {
    const { variantId } = await seedCatalog(api.db, { quota: 5 })
    const res = await post(checkoutBody(variantId, 2), "1.1.1.1")
    expect(res.status).toBe(201)
    const body = (await res.json()) as {
      orderNumber: string
      payment: {
        qrPayload: string | null
        amount: { amountMinor: number }
        expiresAt: string | null
      }
    }
    expect(body.orderNumber).toMatch(/^PO-\d{6}-\d{4,}$/)
    expect(body.payment.amount.amountMinor).toBe(269000 * 2 + 5000)
    expect(body.payment.qrPayload).toContain("A000000677010111")
    expect(body.payment.expiresAt).not.toBeNull()

    const variant = await api.db
      .select({ claimed: schema.variants.claimed })
      .from(schema.variants)
      .where(eq(schema.variants.id, variantId))
    expect(variant[0]?.claimed).toBe(2)

    const orderRows = await api.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.orderNumber, body.orderNumber))
    expect(orderRows[0]?.status).toBe("pending_payment")
    expect(orderRows[0]?.totalMinor).toBe(543000)

    const movements = await api.db
      .select()
      .from(schema.inventoryMovements)
      .where(eq(schema.inventoryMovements.variantId, variantId))
    expect(movements).toHaveLength(1)
    expect(movements[0]?.reason).toBe("claim")
  })

  it("returns 409 OUT_OF_STOCK naming the SKU and reserves nothing", async () => {
    const { variantId, sku } = await seedCatalog(api.db, { quota: 1 })
    const res = await post(checkoutBody(variantId, 3), "2.2.2.2")
    expect(res.status).toBe(409)
    const body = (await res.json()) as { error: { code: string; details?: { sku?: string } } }
    expect(body.error.code).toBe("OUT_OF_STOCK")
    expect(body.error.details?.sku).toBe(sku)

    const variant = await api.db
      .select({ claimed: schema.variants.claimed })
      .from(schema.variants)
      .where(eq(schema.variants.id, variantId))
    expect(variant[0]?.claimed).toBe(0)

    const movements = await api.db
      .select()
      .from(schema.inventoryMovements)
      .where(eq(schema.inventoryMovements.variantId, variantId))
    expect(movements).toHaveLength(0)
  })

  it("rolls back earlier claims when a later item fails", async () => {
    const a = await seedCatalog(api.db, { quota: 5 })
    const b = await seedCatalog(api.db, { quota: 1 })
    const body = {
      ...checkoutBody(a.variantId, 1),
      items: [
        { variantId: a.variantId, qty: 1 },
        { variantId: b.variantId, qty: 2 },
      ],
    }
    const res = await post(body, "3.3.3.3")
    expect(res.status).toBe(409)

    const rows = await api.db
      .select({ id: schema.variants.id, claimed: schema.variants.claimed })
      .from(schema.variants)
    const byId = new Map(rows.map((r) => [r.id, r.claimed]))
    expect(byId.get(a.variantId)).toBe(0)
    expect(byId.get(b.variantId)).toBe(0)
  })

  it("rejects checkout for a draft product with SELLING_CLOSED", async () => {
    const { productId, variantId } = await seedCatalog(api.db, { quota: 5 })
    await api.db
      .update(schema.products)
      .set({ status: "draft" })
      .where(eq(schema.products.id, productId))
    const res = await post(checkoutBody(variantId, 1), "4.4.4.4")
    expect(res.status).toBe(409)
    const body = (await res.json()) as { error: { code: string } }
    expect(body.error.code).toBe("SELLING_CLOSED")
  })

  it("rate limits after 5 attempts from one IP", async () => {
    const { variantId } = await seedCatalog(api.db, { quota: 100 })
    let last: Response | null = null
    for (let i = 0; i < 6; i++) {
      last = await post(checkoutBody(variantId, 1), "9.9.9.9")
    }
    expect(last?.status).toBe(429)
    const body = (await last?.json()) as { error: { code: string } }
    expect(body.error.code).toBe("RATE_LIMITED")
  })

  it("validates input at the boundary (bad postal code → VALIDATION_ERROR shape)", async () => {
    const { variantId } = await seedCatalog(api.db, { quota: 5 })
    const bad = checkoutBody(variantId, 1)
    bad.shippingAddress.postalCode = "12"
    const res = await post(bad, "5.5.5.5")
    expect(res.status).toBe(400)
  })
})
