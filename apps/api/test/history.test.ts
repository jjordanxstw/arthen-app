import { markOrderPaidManually, rejectProof, schema, transitionOrder } from "@arthen/db"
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

describe.runIf(available)("status history", () => {
  let api: TestApi
  let ownerId: string

  beforeAll(async () => {
    api = await setupTestApi()
    const owner = await createOwner(api.db, "owner@history.test", "owner-password-123")
    await signIn(api, owner.email, owner.password)
    const [row] = await api.db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.email, owner.email))
    ownerId = row?.id ?? ""
  })
  afterAll(async () => {
    await api.close()
  })

  it("dates every stage the order is moved through, and shows them to the customer", async () => {
    const { variantId } = await seedCatalog(api.db, { quota: 5 })
    const placed = await api.request("/v1/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "7.1.1.1" },
      body: JSON.stringify(checkoutBody(variantId)),
    })
    expect(placed.status).toBe(201)
    await api.flush()
    const { orderNumber } = (await placed.json()) as { orderNumber: string }
    const [order] = await api.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.orderNumber, orderNumber))
    if (!order) throw new Error("order missing")

    // The order itself is the first line.
    expect(order.statusHistory.map((s) => s.status)).toEqual(["pending_payment"])

    // Paid by hand, then moved along by the admin — each move is stamped in
    // the same UPDATE as the status, in order.
    await markOrderPaidManually(api.db, { orderId: order.id, actorId: ownerId })
    await transitionOrder(api.db, { orderId: order.id, to: "in_production", actorId: ownerId })
    await transitionOrder(api.db, { orderId: order.id, to: "packing", actorId: ownerId })

    const [moved] = await api.db
      .select({ history: schema.orders.statusHistory })
      .from(schema.orders)
      .where(eq(schema.orders.id, order.id))
    const statuses = moved?.history.map((s) => s.status)
    expect(statuses).toEqual(["pending_payment", "confirmed", "in_production", "packing"])
    const times = (moved?.history ?? []).map((s) => Date.parse(s.at))
    expect(times.every((t, i) => i === 0 || t >= (times[i - 1] ?? 0))).toBe(true)

    // The customer's lookup carries the same list.
    const seen = await api.request(
      `/v1/orders/lookup?number=${orderNumber}&email=${encodeURIComponent(order.email)}`,
    )
    expect(seen.status).toBe(200)
    const view = (await seen.json()) as { history: { status: string; at: string }[] }
    expect(view.history.map((s) => s.status)).toEqual(statuses)
  })

  it("keeps a stage entered twice as two lines — the slip rejected and sent again", async () => {
    const { variantId } = await seedCatalog(api.db, { quota: 5 })
    const placed = await api.request("/v1/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "7.1.1.2" },
      body: JSON.stringify(checkoutBody(variantId)),
    })
    await api.flush()
    const { orderNumber, payToken } = (await placed.json()) as {
      orderNumber: string
      payToken: string
    }
    const [order] = await api.db
      .select({ id: schema.orders.id })
      .from(schema.orders)
      .where(eq(schema.orders.orderNumber, orderNumber))
    if (!order) throw new Error("order missing")

    // The way it really happens: a slip comes in, the admin rejects it, and
    // the order is back to awaiting payment.
    const key = `proofs/${orderNumber}/1-slip.png`
    await api.bindings.R2_PRIVATE.put(key, new ArrayBuffer(64), {
      httpMetadata: { contentType: "image/png" },
    })
    const submitted = await api.request(`/v1/checkout/${orderNumber}/proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "7.1.1.3" },
      body: JSON.stringify({ key, token: payToken }),
    })
    expect(submitted.status).toBe(201)
    await rejectProof(api.db, {
      orderId: order.id,
      reviewerId: ownerId,
      reason: "Blurry slip",
      reuploadMinutes: 30,
    })

    const [row] = await api.db
      .select({ history: schema.orders.statusHistory })
      .from(schema.orders)
      .where(eq(schema.orders.id, order.id))
    expect(row?.history.map((s) => s.status)).toEqual([
      "pending_payment",
      "payment_submitted",
      "pending_payment",
    ])
  })
})
