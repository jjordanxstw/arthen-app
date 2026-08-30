import { schema } from "@arthen/db"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { runBackup } from "../src/cron"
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

describe.runIf(available)("GET /v1/admin/orders/:id/proof", () => {
  let api: TestApi
  let cookie: string
  let orderId: string
  let orderNumber: string

  beforeAll(async () => {
    api = await setupTestApi()
    const owner = await createOwner(api.db)
    cookie = await signIn(api, owner.email, owner.password)

    const { variantId } = await seedCatalog(api.db, { quota: 5 })
    const res = await api.request("/v1/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "10.1.0.1" },
      body: JSON.stringify({ ...checkoutBody(variantId, 1), email: "stream@example.com" }),
    })
    expect(res.status).toBe(201)
    const created = (await res.json()) as { orderNumber: string; payToken: string }
    orderNumber = created.orderNumber

    const key = `proofs/${orderNumber}/1-slip.png`
    await api.bindings.R2_PRIVATE.put(key, new ArrayBuffer(256), {
      httpMetadata: { contentType: "image/png" },
    })
    const submit = await api.request(`/v1/checkout/${orderNumber}/proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "10.1.0.2" },
      body: JSON.stringify({ key, token: created.payToken }),
    })
    expect(submit.status).toBe(201)

    const rows = await api.db
      .select({ id: schema.orders.id })
      .from(schema.orders)
      .where(eq(schema.orders.orderNumber, orderNumber))
    orderId = rows[0]?.id as string
  })
  afterAll(async () => {
    await api.close()
  })

  it("streams the slip bytes to a signed-in admin", async () => {
    const res = await api.request(`/v1/admin/orders/${orderId}/proof`, {
      headers: { cookie, origin: "http://localhost:5173" },
    })
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("image/png")
    expect(res.headers.get("Cache-Control")).toBe("private, no-store")
    expect((await res.arrayBuffer()).byteLength).toBe(256)
  })

  it("refuses without a session", async () => {
    const res = await api.request(`/v1/admin/orders/${orderId}/proof`, {
      headers: { origin: "http://localhost:5173" },
    })
    expect(res.status).toBe(401)
  })

  it("falls back to the public bucket for pre-split objects", async () => {
    // Simulate a proof uploaded before the private-bucket split.
    const legacyKey = `proofs/${orderNumber}/0-legacy.jpg`
    await api.bindings.R2.put(legacyKey, new ArrayBuffer(64), {
      httpMetadata: { contentType: "image/jpeg" },
    })
    const payment = await api.db
      .select({ id: schema.payments.id })
      .from(schema.payments)
      .where(eq(schema.payments.orderId, orderId))
    await api.db
      .update(schema.paymentProofs)
      .set({ r2Key: legacyKey })
      .where(eq(schema.paymentProofs.paymentId, payment[0]?.id as string))

    const res = await api.request(`/v1/admin/orders/${orderId}/proof`, {
      headers: { cookie, origin: "http://localhost:5173" },
    })
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("image/jpeg")
  })
})

describe.runIf(available)("cron backup retention", () => {
  let api: TestApi

  beforeAll(async () => {
    api = await setupTestApi()
  })
  afterAll(async () => {
    await api.close()
  })

  it("writes today's backup to the private bucket and prunes old ones", async () => {
    await api.bindings.R2_PRIVATE.put("backups/2020-01-01.json.gz", new ArrayBuffer(8), {
      httpMetadata: { contentType: "application/gzip" },
    })
    await runBackup(api.deps, api.bindings)

    const today = new Date().toISOString().slice(0, 10)
    expect(await api.bindings.R2_PRIVATE.head(`backups/${today}.json.gz`)).not.toBeNull()
    expect(await api.bindings.R2_PRIVATE.head("backups/2020-01-01.json.gz")).toBeNull()
  })
})
