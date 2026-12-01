import { approveProof, expireDueOrders, rejectProof, schema } from "@arthen/db"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
  checkoutBody,
  createOwner,
  dbAvailable,
  seedCatalog,
  setupTestApi,
  signIn,
  type TestApi,
} from "./helpers"

const available = await dbAvailable()

/**
 * The money path: the pay window, slip review, and the owner's tools for
 * matching a bank transfer to an order.
 */
describe.runIf(available)("payments", () => {
  let api: TestApi
  let cookie: string
  let ownerId: string
  let seq = 0

  beforeAll(async () => {
    api = await setupTestApi()
    const owner = await createOwner(api.db, "owner@payments.test", "owner-password-123")
    cookie = await signIn(api, owner.email, owner.password)
    const [row] = await api.db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.email, owner.email))
    ownerId = row?.id ?? ""
  })
  afterAll(async () => {
    await api.close()
  })

  const authed = (path: string, init: RequestInit = {}) =>
    api.request(path, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        origin: "http://localhost:5173",
        Cookie: cookie,
        ...(init.headers ?? {}),
      },
    })

  /** A fresh customer each time: own IP, email and phone, so no limiter trips. */
  const placeOrder = async (variantId: string, extra: Record<string, unknown> = {}) => {
    seq += 1
    const phone = `08${String(10_000_000 + seq).slice(-8)}`
    const res = await api.request("/v1/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": `10.9.0.${seq}` },
      body: JSON.stringify({
        ...checkoutBody(variantId, 1),
        email: `buyer${seq}@payments.test`,
        phone,
        ...extra,
      }),
    })
    return res
  }

  const orderRow = async (orderNumber: string) => {
    const [row] = await api.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.orderNumber, orderNumber))
    if (!row) throw new Error(`order ${orderNumber} missing`)
    return row
  }

  const claimed = async (variantId: string) => {
    const [row] = await api.db
      .select({ claimed: schema.variants.claimed })
      .from(schema.variants)
      .where(eq(schema.variants.id, variantId))
    return row?.claimed ?? -1
  }

  const uploadSlip = async (orderNumber: string, token: string) => {
    const key = `proofs/${orderNumber}/${Date.now()}-slip.png`
    await api.bindings.R2_PRIVATE.put(key, new ArrayBuffer(128), {
      httpMetadata: { contentType: "image/png" },
    })
    seq += 1
    return api.request(`/v1/checkout/${orderNumber}/proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": `10.8.0.${seq}` },
      body: JSON.stringify({ key, token }),
    })
  }

  /** Checkout + slip, leaving the order in payment_submitted. */
  const submittedOrder = async (variantId: string) => {
    const res = await placeOrder(variantId)
    expect(res.status).toBe(201)
    const created = (await res.json()) as { orderNumber: string; payToken: string }
    expect((await uploadSlip(created.orderNumber, created.payToken)).status).toBe(201)
    return { ...created, id: (await orderRow(created.orderNumber)).id }
  }

  const errorCode = async (res: Response) =>
    ((await res.json()) as { error?: { code?: string } }).error?.code

  describe("pay window", () => {
    it("gives a storefront order 30 minutes", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 5 })
      const before = Date.now()
      const res = await placeOrder(variantId)
      expect(res.status).toBe(201)
      const body = (await res.json()) as { payment: { expiresAt: string } }
      const ms = new Date(body.payment.expiresAt).getTime() - before
      expect(ms).toBeGreaterThan(29 * 60_000)
      expect(ms).toBeLessThanOrEqual(30 * 60_000 + 5_000)
    })

    it("gives an order keyed in from admin 24 hours", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 5 })
      const res = await authed("/v1/admin/orders", {
        method: "POST",
        body: JSON.stringify(checkoutBody(variantId, 1)),
      })
      expect(res.status).toBe(201)
      const { orderNumber } = (await res.json()) as { orderNumber: string }
      const row = await orderRow(orderNumber)
      const hours = ((row.expiresAt?.getTime() ?? 0) - row.createdAt.getTime()) / 3_600_000
      expect(hours).toBeCloseTo(24, 1)
    })

    it("closes on the deadline even before the expiry cron runs", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 5 })
      const res = await placeOrder(variantId)
      const { orderNumber, payToken } = (await res.json()) as {
        orderNumber: string
        payToken: string
      }
      // Deadline passed; the cron has not been near it.
      await api.db
        .update(schema.orders)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(schema.orders.orderNumber, orderNumber))

      const view = await api.request(`/v1/checkout/${orderNumber}/payment?token=${payToken}`)
      const payment = (await view.json()) as {
        orderStatus: string
        qrPayload: string | null
        expiresAt: string | null
      }
      expect(payment.orderStatus).toBe("expired")
      expect(payment.qrPayload).toBeNull()

      const late = await uploadSlip(orderNumber, payToken)
      expect(await errorCode(late)).toBe("ORDER_EXPIRED")
      expect((await orderRow(orderNumber)).status).toBe("pending_payment") // untouched
    })

    it("hides the QR and the countdown once a slip is under review", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 5 })
      const order = await submittedOrder(variantId)
      const view = await api.request(
        `/v1/checkout/${order.orderNumber}/payment?token=${order.payToken}`,
      )
      const payment = (await view.json()) as { qrPayload: string | null; expiresAt: string | null }
      expect(payment.qrPayload).toBeNull()
      expect(payment.expiresAt).toBeNull()
    })
  })

  describe("slip review", () => {
    it("first rejection: 30 minutes to re-upload; second: cancelled and stock released", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 5 })
      const order = await submittedOrder(variantId)
      expect(await claimed(variantId)).toBe(1)

      const first = await authed(`/v1/admin/orders/${order.id}/reject-proof`, {
        method: "POST",
        body: JSON.stringify({ reason: "Amount does not match" }),
      })
      expect(first.status).toBe(200)
      expect(((await first.json()) as { status: string }).status).toBe("pending_payment")
      const afterFirst = await orderRow(order.orderNumber)
      const window = (afterFirst.expiresAt?.getTime() ?? 0) - Date.now()
      expect(window).toBeGreaterThan(29 * 60_000)
      expect(window).toBeLessThanOrEqual(30 * 60_000)

      const detail = await authed(`/v1/admin/orders/${order.id}`)
      expect(((await detail.json()) as { proofRejections: number }).proofRejections).toBe(1)

      expect((await uploadSlip(order.orderNumber, order.payToken)).status).toBe(201)
      const second = await authed(`/v1/admin/orders/${order.id}/reject-proof`, {
        method: "POST",
        body: JSON.stringify({ reason: "Same slip again" }),
      })
      expect(((await second.json()) as { status: string }).status).toBe("cancelled")

      const cancelled = await orderRow(order.orderNumber)
      expect(cancelled.status).toBe("cancelled")
      expect(cancelled.cancelledAt).not.toBeNull()
      expect(await claimed(variantId)).toBe(0)
      const [payment] = await api.db
        .select({ status: schema.payments.status })
        .from(schema.payments)
        .where(eq(schema.payments.orderId, order.id))
      expect(payment?.status).toBe("failed")
    })

    it("approve and reject racing: exactly one wins and the order stays consistent", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 5 })
      for (let round = 0; round < 5; round++) {
        const order = await submittedOrder(variantId)
        const results = await Promise.allSettled([
          approveProof(api.db, { orderId: order.id, reviewerId: ownerId }),
          rejectProof(api.db, {
            orderId: order.id,
            reviewerId: ownerId,
            reason: "racing",
            reuploadMinutes: 30,
          }),
        ])
        const won = results.filter((r) => r.status === "fulfilled")
        expect(won).toHaveLength(1)

        const row = await orderRow(order.orderNumber)
        const [proof] = await api.db
          .select({ status: schema.paymentProofs.status })
          .from(schema.paymentProofs)
          .innerJoin(schema.payments, eq(schema.payments.id, schema.paymentProofs.paymentId))
          .where(eq(schema.payments.orderId, order.id))
        if (results[0].status === "fulfilled") {
          expect(row.status).toBe("confirmed")
          expect(proof?.status).toBe("approved")
        } else {
          expect(row.status).toBe("pending_payment")
          expect(proof?.status).toBe("rejected")
        }
      }
    })

    it("the generic status change cannot confirm an order", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 5 })
      const order = await submittedOrder(variantId)
      const res = await authed(`/v1/admin/orders/${order.id}/transition`, {
        method: "POST",
        body: JSON.stringify({ to: "confirmed" }),
      })
      expect(await errorCode(res)).toBe("INVALID_TRANSITION")
      expect((await orderRow(order.orderNumber)).status).toBe("payment_submitted")
    })
  })

  describe("zero total", () => {
    it("refuses a code that would make the order free, before anything is reserved", async () => {
      // A discount never touches shipping, so zero takes a 100% code on an
      // order that ships free.
      const { productId, variantId } = await seedCatalog(api.db, { quota: 5, price: 50_000 })
      await api.db
        .update(schema.products)
        .set({ shippingMinor: 0 })
        .where(eq(schema.products.id, productId))
      await api.db
        .insert(schema.discounts)
        .values({ code: "ALLFREE", kind: "percentage", value: 100 })
      const before = await claimed(variantId)

      const quote = await api.request("/v1/checkout/discount", {
        method: "POST",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": "10.7.0.1" },
        body: JSON.stringify({ items: [{ variantId, qty: 1 }], code: "ALLFREE" }),
      })
      expect(await errorCode(quote)).toBe("VALIDATION_ERROR")

      const res = await placeOrder(variantId, { discountCode: "ALLFREE" })
      expect(await errorCode(res)).toBe("VALIDATION_ERROR")
      expect(await claimed(variantId)).toBe(before)
    })
  })

  describe("owner tools", () => {
    it("mark as paid confirms an unpaid order and keeps the bank reference", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 5 })
      const res = await placeOrder(variantId)
      const { orderNumber } = (await res.json()) as { orderNumber: string }
      const { id } = await orderRow(orderNumber)

      const tooShort = await authed(`/v1/admin/orders/${id}/mark-paid`, {
        method: "POST",
        body: JSON.stringify({ reference: "x" }),
      })
      expect(tooShort.status).toBe(400)

      const ok = await authed(`/v1/admin/orders/${id}/mark-paid`, {
        method: "POST",
        body: JSON.stringify({ reference: "SCB 14:32 ฿2,740 from TEST CUSTOMER" }),
      })
      expect(ok.status).toBe(200)
      expect((await orderRow(orderNumber)).status).toBe("confirmed")
      const [payment] = await api.db
        .select()
        .from(schema.payments)
        .where(eq(schema.payments.orderId, id))
      expect(payment?.status).toBe("succeeded")
      expect(payment?.manualReference).toBe("SCB 14:32 ฿2,740 from TEST CUSTOMER")

      const [audit] = await api.db
        .select()
        .from(schema.adminActions)
        .where(eq(schema.adminActions.action, "order.mark_paid"))
      expect(audit?.entityId).toBe(id)
    })

    it("mark as paid refuses an order whose slip is waiting", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 5 })
      const order = await submittedOrder(variantId)
      const res = await authed(`/v1/admin/orders/${order.id}/mark-paid`, {
        method: "POST",
        body: JSON.stringify({ reference: "SCB 10:00" }),
      })
      expect(await errorCode(res)).toBe("INVALID_TRANSITION")
    })

    it("confirm late payment wins the stock back for an expired order", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 5 })
      const res = await placeOrder(variantId)
      const { orderNumber } = (await res.json()) as { orderNumber: string }
      const { id } = await orderRow(orderNumber)
      await api.db
        .update(schema.reservations)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(schema.reservations.orderId, id))
      await expireDueOrders(api.db)
      expect((await orderRow(orderNumber)).status).toBe("expired")
      expect(await claimed(variantId)).toBe(0)

      const ok = await authed(`/v1/admin/orders/${id}/confirm-late`, {
        method: "POST",
        body: JSON.stringify({ reference: "SCB 15:10 paid after expiry" }),
      })
      expect(ok.status).toBe(200)
      expect((await orderRow(orderNumber)).status).toBe("confirmed")
      expect(await claimed(variantId)).toBe(1)
    })

    it("confirm late payment refuses when the size has sold out since", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 1 })
      const res = await placeOrder(variantId)
      const { orderNumber } = (await res.json()) as { orderNumber: string }
      const { id } = await orderRow(orderNumber)
      await api.db
        .update(schema.reservations)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(schema.reservations.orderId, id))
      await expireDueOrders(api.db)
      // Someone else buys the last one.
      expect((await placeOrder(variantId)).status).toBe(201)

      const refused = await authed(`/v1/admin/orders/${id}/confirm-late`, {
        method: "POST",
        body: JSON.stringify({ reference: "SCB 15:10" }),
      })
      expect(await errorCode(refused)).toBe("OUT_OF_STOCK")
      expect((await orderRow(orderNumber)).status).toBe("expired")
      expect(await claimed(variantId)).toBe(1)
    })

    it("payments page finds an order by amount and by state", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 5, price: 123_400 })
      const res = await placeOrder(variantId)
      const { orderNumber } = (await res.json()) as { orderNumber: string }
      // 1,234.00 + 50.00 shipping
      const byAmount = await authed("/v1/admin/payments?amount=1,284")
      expect(byAmount.status).toBe(200)
      const page = (await byAmount.json()) as {
        items: { orderNumber: string; recipient: string; amount: { amountMinor: number } }[]
        total: number
      }
      expect(page.items.map((i) => i.orderNumber)).toContain(orderNumber)
      expect(page.items.every((i) => i.amount.amountMinor === 128_400)).toBe(true)
      expect(page.items.find((i) => i.orderNumber === orderNumber)?.recipient).toBe("Test Customer")

      const waiting = (await (await authed("/v1/admin/payments?state=waiting")).json()) as {
        items: { orderNumber: string; orderStatus: string }[]
      }
      expect(waiting.items.map((i) => i.orderNumber)).toContain(orderNumber)
      expect(waiting.items.every((i) => i.orderStatus === "pending_payment")).toBe(true)

      const paid = (await (await authed("/v1/admin/payments?state=paid")).json()) as {
        items: { orderNumber: string }[]
      }
      expect(paid.items.map((i) => i.orderNumber)).not.toContain(orderNumber)

      const bad = await authed("/v1/admin/payments?amount=abc")
      expect(bad.status).toBe(400)
    })

    it("serves slips with headers that keep them inert", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 5 })
      const order = await submittedOrder(variantId)
      const res = await authed(`/v1/admin/orders/${order.id}/proof`)
      expect(res.status).toBe(200)
      expect(res.headers.get("x-content-type-options")).toBe("nosniff")
      // From securityHeaders, which covers every API response.
      expect(res.headers.get("content-security-policy")).toContain("default-src 'none'")
      expect(res.headers.get("content-security-policy")).toContain("sandbox")
    })
  })
})
