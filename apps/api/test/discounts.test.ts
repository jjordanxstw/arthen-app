import { quoteDiscount, schema } from "@arthen/db"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { checkoutBody, dbAvailable, seedCatalog, setupTestApi, type TestApi } from "./helpers"

const available = await dbAvailable()

describe.runIf(available)("discounts", () => {
  let api: TestApi

  beforeAll(async () => {
    api = await setupTestApi()
  })
  afterAll(async () => {
    await api.close()
  })

  const makeCode = async (
    overrides: Partial<typeof schema.discounts.$inferInsert> & { code: string },
  ) => {
    const rows = await api.db
      .insert(schema.discounts)
      .values({ kind: "percentage", value: 10, ...overrides })
      .returning()
    const row = rows[0]
    if (!row) throw new Error("discount insert failed")
    return row
  }

  const cart = { subtotalMinor: 100_000, shippingMinor: 5_000 }

  it("takes a percentage off the subtotal, never the shipping", async () => {
    await makeCode({ code: "TEN", kind: "percentage", value: 10 })
    const quote = await quoteDiscount(api.db, { code: "TEN", ...cart })
    expect(quote.amountMinor).toBe(10_000)
    expect(quote.freeShipping).toBe(false)
  })

  it("matches a code however it was typed", async () => {
    await makeCode({ code: "CASE", kind: "fixed", value: 2_500 })
    for (const typed of ["case", "Case", " CASE "]) {
      await expect(quoteDiscount(api.db, { code: typed, ...cart })).resolves.toMatchObject({
        amountMinor: 2_500,
      })
    }
  })

  it("never discounts more than the cart is worth", async () => {
    await makeCode({ code: "HUGE", kind: "fixed", value: 999_999 })
    const quote = await quoteDiscount(api.db, { code: "HUGE", ...cart })
    expect(quote.amountMinor).toBe(cart.subtotalMinor)
  })

  it("prices free shipping as the postage, not as zero", async () => {
    await makeCode({ code: "FREESHIP", kind: "free_shipping", value: 0 })
    const quote = await quoteDiscount(api.db, { code: "FREESHIP", ...cart })
    expect(quote.freeShipping).toBe(true)
    expect(quote.amountMinor).toBe(cart.shippingMinor)
  })

  it("says why it refused, not just that it did", async () => {
    await makeCode({ code: "OFF", isActive: false })
    await expect(quoteDiscount(api.db, { code: "OFF", ...cart })).rejects.toThrow(/not valid/i)

    await makeCode({ code: "LATER", startsAt: new Date(Date.now() + 86_400_000) })
    await expect(quoteDiscount(api.db, { code: "LATER", ...cart })).rejects.toThrow(
      /not active yet/i,
    )

    await makeCode({ code: "GONE", endsAt: new Date(Date.now() - 86_400_000) })
    await expect(quoteDiscount(api.db, { code: "GONE", ...cart })).rejects.toThrow(/expired/i)

    await makeCode({ code: "BIGSPEND", minSubtotalMinor: 500_000 })
    await expect(quoteDiscount(api.db, { code: "BIGSPEND", ...cart })).rejects.toThrow(/at least/i)

    await makeCode({ code: "USEDUP", maxRedemptions: 2, redemptions: 2 })
    await expect(quoteDiscount(api.db, { code: "USEDUP", ...cart })).rejects.toThrow(
      /fully claimed/i,
    )

    await expect(quoteDiscount(api.db, { code: "NOSUCHCODE", ...cart })).rejects.toThrow(
      /not valid/i,
    )
  })

  it("counts a per-customer cap against that customer only", async () => {
    const code = await makeCode({ code: "ONEEACH", maxPerCustomer: 1 })
    const [order] = await api.db.select().from(schema.orders).limit(1)
    await api.db.insert(schema.discountRedemptions).values({
      discountId: code.id,
      orderId: order?.id ?? (await seedOrder()),
      email: "repeat@example.com",
      amountMinor: 1,
    })
    await expect(
      quoteDiscount(api.db, { code: "ONEEACH", ...cart, email: "repeat@example.com" }),
    ).rejects.toThrow(/already used/i)
    // Someone else is unaffected.
    await expect(
      quoteDiscount(api.db, { code: "ONEEACH", ...cart, email: "other@example.com" }),
    ).resolves.toBeDefined()
  })

  async function seedOrder(): Promise<string> {
    const { variantId } = await seedCatalog(api.db, { quota: 5 })
    const res = await api.request("/v1/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "7.7.7.1" },
      body: JSON.stringify(checkoutBody(variantId, 1)),
    })
    const { orderNumber } = (await res.json()) as { orderNumber: string }
    const [row] = await api.db
      .select({ id: schema.orders.id })
      .from(schema.orders)
      .where(eq(schema.orders.orderNumber, orderNumber))
    if (!row) throw new Error("order not found")
    return row.id
  }

  it("applies the code at checkout and records the redemption with the order", async () => {
    await makeCode({ code: "CHECKOUT20", kind: "percentage", value: 20 })
    const { variantId } = await seedCatalog(api.db, { quota: 5, price: 100_000 })
    const res = await api.request("/v1/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "7.7.7.2" },
      body: JSON.stringify({ ...checkoutBody(variantId, 1), discountCode: "CHECKOUT20" }),
    })
    expect(res.status).toBe(201)
    const { orderNumber } = (await res.json()) as { orderNumber: string }

    const [order] = await api.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.orderNumber, orderNumber))
    expect(order?.discountMinor).toBe(20_000)
    expect(order?.totalMinor).toBe(100_000 - 20_000 + (order?.shippingMinor ?? 0))

    const redemptions = await api.db
      .select()
      .from(schema.discountRedemptions)
      .where(eq(schema.discountRedemptions.orderId, order?.id ?? ""))
    expect(redemptions).toHaveLength(1)
    expect(redemptions[0]?.amountMinor).toBe(20_000)

    const [after] = await api.db
      .select()
      .from(schema.discounts)
      .where(eq(schema.discounts.code, "CHECKOUT20"))
    expect(after?.redemptions).toBe(1)
  })

  it("refuses the whole checkout when the code is bad, rather than quietly ignoring it", async () => {
    const { variantId } = await seedCatalog(api.db, { quota: 5 })
    const res = await api.request("/v1/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "7.7.7.3" },
      body: JSON.stringify({ ...checkoutBody(variantId, 1), discountCode: "NOPENOPE" }),
    })
    expect(res.status).toBe(400)
  })

  it("cannot be pushed past its redemption cap", async () => {
    const code = await makeCode({ code: "ONLYONE", maxRedemptions: 1 })
    const { variantId } = await seedCatalog(api.db, { quota: 10 })

    const attempt = (ip: string) =>
      api.request("/v1/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": ip },
        body: JSON.stringify({
          ...checkoutBody(variantId, 1),
          email: `${ip}@example.com`,
          discountCode: "ONLYONE",
        }),
      })

    const first = await attempt("7.7.8.1")
    expect(first.status).toBe(201)
    const second = await attempt("7.7.8.2")
    expect(second.status).toBe(400)

    const [after] = await api.db
      .select()
      .from(schema.discounts)
      .where(eq(schema.discounts.id, code.id))
    expect(after?.redemptions).toBe(1)
  })
})
