import {
  createStaff,
  listStaff,
  markOrderPaidManually,
  priceCart,
  recordRefund,
  removeStaff,
  schema,
  setStaffRole,
} from "@arthen/db"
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

describe.runIf(available)("operations", () => {
  let api: TestApi
  let ownerId: string
  let cookie: string

  beforeAll(async () => {
    api = await setupTestApi()
    const owner = await createOwner(api.db, "owner@ops.test", "owner-password-123")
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

  const placeOrder = async (opts: { price?: number; qty?: number; ip: string }) => {
    const { variantId } = await seedCatalog(api.db, { quota: 10, price: opts.price ?? 100_000 })
    const res = await api.request("/v1/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": opts.ip },
      body: JSON.stringify(checkoutBody(variantId, opts.qty ?? 1)),
    })
    expect(res.status).toBe(201)
    await api.flush()
    const { orderNumber } = (await res.json()) as { orderNumber: string }
    const [order] = await api.db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.orderNumber, orderNumber))
    if (!order) throw new Error("order missing")
    return { order, variantId }
  }

  describe("refunds", () => {
    it("records a partial refund without touching the order status", async () => {
      const { order } = await placeOrder({ ip: "9.1.1.1" })
      await api.db
        .update(schema.orders)
        .set({ status: "confirmed", confirmedAt: new Date() })
        .where(eq(schema.orders.id, order.id))

      const row = await recordRefund(api.db, {
        orderId: order.id,
        amountMinor: 5_000,
        reason: "Shipping refunded — late",
        closeOrder: false,
        actorId: ownerId,
      })
      expect(row?.amountMinor).toBe(5_000)
      expect(row?.closesOrder).toBe(false)

      const [after] = await api.db
        .select({ status: schema.orders.status })
        .from(schema.orders)
        .where(eq(schema.orders.id, order.id))
      expect(after?.status).toBe("confirmed")
    })

    it("refuses to refund more than was paid, across several refunds", async () => {
      const { order } = await placeOrder({ ip: "9.1.1.2" })
      await api.db
        .update(schema.orders)
        .set({ status: "confirmed", confirmedAt: new Date() })
        .where(eq(schema.orders.id, order.id))

      await recordRefund(api.db, {
        orderId: order.id,
        amountMinor: order.totalMinor - 1_000,
        reason: "most of it",
        closeOrder: false,
        actorId: ownerId,
      })
      await expect(
        recordRefund(api.db, {
          orderId: order.id,
          amountMinor: 2_000,
          reason: "too much",
          closeOrder: false,
          actorId: ownerId,
        }),
      ).rejects.toThrow(/more than was paid/i)
    })

    it("closes the order and returns its units when asked to", async () => {
      const { order, variantId } = await placeOrder({ ip: "9.1.1.3", qty: 2 })
      await api.db
        .update(schema.orders)
        .set({ status: "confirmed", confirmedAt: new Date() })
        .where(eq(schema.orders.id, order.id))
      const [before] = await api.db
        .select({ claimed: schema.variants.claimed })
        .from(schema.variants)
        .where(eq(schema.variants.id, variantId))

      const res = await authed(`/v1/admin/orders/${order.id}/refunds`, {
        method: "POST",
        body: JSON.stringify({
          amountMinor: order.totalMinor,
          reason: "Full refund",
          closeOrder: true,
        }),
      })
      expect(res.status).toBe(201)

      const [after] = await api.db
        .select({ status: schema.orders.status })
        .from(schema.orders)
        .where(eq(schema.orders.id, order.id))
      expect(after?.status).toBe("refunded")
      const [stock] = await api.db
        .select({ claimed: schema.variants.claimed })
        .from(schema.variants)
        .where(eq(schema.variants.id, variantId))
      expect(stock?.claimed).toBe((before?.claimed ?? 0) - 2)
    })
  })

  describe("manual orders", () => {
    it("creates an order through the admin and returns a pay link", async () => {
      const { variantId } = await seedCatalog(api.db, { quota: 5 })
      const res = await authed("/v1/admin/orders", {
        method: "POST",
        body: JSON.stringify({ ...checkoutBody(variantId, 1), adminNote: "Sold on LINE" }),
      })
      expect(res.status).toBe(201)
      const body = (await res.json()) as { orderNumber: string; payUrl: string }
      expect(body.payUrl).toContain(`/pay/${body.orderNumber}?t=`)
    })

    it("marks a hand-paid order confirmed and consumes its reservation", async () => {
      const { order, variantId } = await placeOrder({ ip: "9.2.2.1" })
      await markOrderPaidManually(api.db, { orderId: order.id, actorId: ownerId })

      const [after] = await api.db
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, order.id))
      expect(after?.status).toBe("confirmed")
      expect(after?.confirmedAt).not.toBeNull()

      const [payment] = await api.db
        .select({ status: schema.payments.status })
        .from(schema.payments)
        .where(eq(schema.payments.orderId, order.id))
      expect(payment?.status).toBe("succeeded")

      // The hold is consumed, not released — the cron must not give it back.
      const held = await api.db
        .select()
        .from(schema.reservations)
        .where(eq(schema.reservations.orderId, order.id))
      expect(held.every((r) => r.released)).toBe(true)
      const [variant] = await api.db
        .select({ claimed: schema.variants.claimed })
        .from(schema.variants)
        .where(eq(schema.variants.id, variantId))
      expect(variant?.claimed).toBe(1)
    })
  })

  describe("bulk transition", () => {
    it("moves what it can and names what it could not", async () => {
      const a = await placeOrder({ ip: "9.3.3.1" })
      const b = await placeOrder({ ip: "9.3.3.2" })
      // b is already cancelled — cancelling again is illegal.
      await api.db
        .update(schema.orders)
        .set({ status: "cancelled", cancelledAt: new Date() })
        .where(eq(schema.orders.id, b.order.id))

      const res = await authed("/v1/admin/orders/bulk/transition", {
        method: "POST",
        body: JSON.stringify({ ids: [a.order.id, b.order.id], to: "cancelled" }),
      })
      expect(res.status).toBe(200)
      const body = (await res.json()) as { done: number; failed: { id: string }[] }
      expect(body.done).toBe(1)
      expect(body.failed.map((f) => f.id)).toEqual([b.order.id])
    })
  })

  describe("shipping profile", () => {
    const setProfile = (shipping: unknown) =>
      api.db
        .update(schema.siteSettings)
        .set({ shipping: shipping as never })
        .where(eq(schema.siteSettings.id, 1))

    it("charges the per-product flat rate when no profile is set", async () => {
      await setProfile({ freeOverMinor: null, weightTiers: [], overweightMinor: null })
      const { variantId } = await seedCatalog(api.db, { quota: 5, price: 100_000 })
      const { totals } = await priceCart(api.db, [{ variantId, qty: 1 }], new Date())
      expect(totals.shipping.amountMinor).toBe(5_000)
    })

    it("ships free above the threshold", async () => {
      await setProfile({ freeOverMinor: 150_000, weightTiers: [], overweightMinor: null })
      const { variantId } = await seedCatalog(api.db, { quota: 5, price: 100_000 })
      const below = await priceCart(api.db, [{ variantId, qty: 1 }], new Date())
      expect(below.totals.shipping.amountMinor).toBe(5_000)
      const above = await priceCart(api.db, [{ variantId, qty: 2 }], new Date())
      expect(above.totals.shipping.amountMinor).toBe(0)
    })

    it("prices by weight when tiers are set, falling to overweight past the last", async () => {
      await setProfile({
        freeOverMinor: null,
        weightTiers: [
          { uptoGrams: 500, priceMinor: 4_000 },
          { uptoGrams: 1000, priceMinor: 6_000 },
        ],
        overweightMinor: 9_000,
      })
      // seedCatalog variants default to 400g.
      const { variantId } = await seedCatalog(api.db, { quota: 10, price: 10_000 })
      expect(
        (await priceCart(api.db, [{ variantId, qty: 1 }], new Date())).totals.shipping.amountMinor,
      ).toBe(4_000)
      expect(
        (await priceCart(api.db, [{ variantId, qty: 2 }], new Date())).totals.shipping.amountMinor,
      ).toBe(6_000)
      expect(
        (await priceCart(api.db, [{ variantId, qty: 3 }], new Date())).totals.shipping.amountMinor,
      ).toBe(9_000)
      await setProfile({ freeOverMinor: null, weightTiers: [], overweightMinor: null })
    })
  })

  describe("staff", () => {
    it("creates an account that can sign in", async () => {
      const row = await createStaff(api.db, {
        email: "New.Admin@Ops.Test",
        name: "New Admin",
        password: "a-long-enough-password",
        role: "admin",
      })
      expect(row.email).toBe("new.admin@ops.test")
      await expect(signIn(api, row.email, "a-long-enough-password")).resolves.toContain(
        "better-auth",
      )
    })

    it("never leaves the shop without an owner", async () => {
      const staff = await listStaff(api.db)
      const owners = staff.filter((s) => s.role === "owner")
      expect(owners.length).toBeGreaterThan(0)
      if (owners.length === 1) {
        const only = owners[0]?.id ?? ""
        await expect(setStaffRole(api.db, only, "admin")).rejects.toThrow(/at least one owner/i)
        await expect(removeStaff(api.db, only)).rejects.toThrow(/at least one owner/i)
      }
    })

    it("keeps staff management to owners", async () => {
      const admin = await createStaff(api.db, {
        email: "plain.admin@ops.test",
        name: "Plain",
        password: "another-long-password",
        role: "admin",
      })
      const adminCookie = await signIn(api, admin.email, "another-long-password")
      const res = await api.request("/v1/admin/staff", {
        headers: { origin: "http://localhost:5173", Cookie: adminCookie },
      })
      expect(res.status).toBe(403)
      const asOwner = await authed("/v1/admin/staff")
      expect(asOwner.status).toBe(200)
    })

    it("ends every session when a password is reset", async () => {
      const staff = await createStaff(api.db, {
        email: "reset.me@ops.test",
        name: "Reset",
        password: "the-first-password",
        role: "admin",
      })
      const session = await signIn(api, staff.email, "the-first-password")
      const before = await api.request("/v1/admin/stats", {
        headers: { origin: "http://localhost:5173", Cookie: session },
      })
      expect(before.status).toBe(200)

      const res = await authed(`/v1/admin/staff/${staff.id}/password`, {
        method: "POST",
        body: JSON.stringify({ password: "the-second-password" }),
      })
      expect(res.status).toBe(200)
      const after = await api.request("/v1/admin/stats", {
        headers: { origin: "http://localhost:5173", Cookie: session },
      })
      expect(after.status).toBe(401)
    })
  })

  describe("notification log", () => {
    it("records what the shop tried to send, with the rendered body", async () => {
      const { order } = await placeOrder({ ip: "9.4.4.1" })
      const rows = await api.db
        .select()
        .from(schema.notifications)
        .where(eq(schema.notifications.orderId, order.id))
      // Checkout pushes a LINE message to the owner; without credentials it is
      // logged as skipped rather than lost.
      expect(rows.some((r) => r.template === "admin.new_order")).toBe(true)
      expect(rows.every((r) => r.body.length > 0)).toBe(true)
      expect(rows[0]?.status).toBe("skipped")
    })
  })
})
