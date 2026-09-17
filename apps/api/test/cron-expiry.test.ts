import { schema } from "@arthen/db"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { runExpiry } from "../src/cron"
import { armWatermark, isDue, readWatermark, writeWatermark } from "../src/expiry"
import {
  checkoutBody,
  dbAvailable,
  fakeKv,
  seedCatalog,
  setupTestApi,
  type TestApi,
} from "./helpers"

describe("expiry watermark", () => {
  it("treats a missing key as unknown so the database is consulted", async () => {
    const kv = fakeKv()
    const mark = await readWatermark(kv)
    expect(mark.kind).toBe("unknown")
    expect(isDue(mark, new Date())).toBe(true)
  })

  it("skips the database when nothing is held", async () => {
    const kv = fakeKv()
    await writeWatermark(kv, null)
    expect(isDue(await readWatermark(kv), new Date())).toBe(false)
  })

  it("skips while the next hold is still in the future, runs once it is due", async () => {
    const kv = fakeKv()
    const due = new Date(Date.now() + 60_000)
    await writeWatermark(kv, due)
    expect(isDue(await readWatermark(kv), new Date())).toBe(false)
    expect(isDue(await readWatermark(kv), new Date(due.getTime() + 1))).toBe(true)
  })

  it("arms only downwards, so the cron can be early but never late", async () => {
    const kv = fakeKv()
    const early = new Date(Date.now() + 60_000)
    const late = new Date(Date.now() + 600_000)

    await armWatermark(kv, late)
    expect(await readWatermark(kv)).toEqual({ kind: "at", at: late })

    await armWatermark(kv, early)
    expect(await readWatermark(kv)).toEqual({ kind: "at", at: early })

    await armWatermark(kv, late)
    expect(await readWatermark(kv)).toEqual({ kind: "at", at: early })
  })

  it("leaves an unknown watermark unknown — that is stricter than any date", async () => {
    const kv = fakeKv()
    await armWatermark(kv, new Date(Date.now() + 60_000))
    await kv.delete("expiry:next")
    expect((await readWatermark(kv)).kind).toBe("unknown")
  })

  it("falls back to a database pass when KV throws", async () => {
    const broken = {
      get: () => Promise.reject(new Error("KV down")),
      put: () => Promise.reject(new Error("KV down")),
    } as unknown as KVNamespace
    expect((await readWatermark(broken)).kind).toBe("unknown")
    // Arming must not surface the failure to the caller (checkout must not fail).
    await expect(armWatermark(broken, new Date())).resolves.toBeUndefined()
  })
})

const available = await dbAvailable()

describe.runIf(available)("runExpiry", () => {
  let api: TestApi

  beforeAll(async () => {
    api = await setupTestApi()
  })
  afterAll(async () => {
    await api.close()
  })
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("does not touch Postgres when the watermark says nothing is due", async () => {
    const kv = fakeKv()
    await writeWatermark(kv, null)
    const execute = vi.spyOn(api.deps.db, "transaction")
    await runExpiry(api.deps, kv)
    expect(execute).not.toHaveBeenCalled()
  })

  it("releases a hold once it falls due and records the next watermark", async () => {
    const kv = fakeKv()
    const { variantId } = await seedCatalog(api.db, { quota: 5 })
    const res = await api.request("/v1/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "9.9.9.9" },
      body: JSON.stringify(checkoutBody(variantId, 1)),
    })
    expect(res.status).toBe(201)
    const { orderNumber } = (await res.json()) as { orderNumber: string }

    // Pull the hold into the past, the way the runbook does by hand.
    const past = new Date(Date.now() - 1000)
    const [order] = await api.db
      .select({ id: schema.orders.id })
      .from(schema.orders)
      .where(eq(schema.orders.orderNumber, orderNumber))
    if (!order) throw new Error("order missing")
    await api.db
      .update(schema.orders)
      .set({ expiresAt: past })
      .where(eq(schema.orders.id, order.id))
    await api.db
      .update(schema.reservations)
      .set({ expiresAt: past })
      .where(eq(schema.reservations.orderId, order.id))

    await writeWatermark(kv, past)
    await runExpiry(api.deps, kv)

    const [after] = await api.db
      .select({ status: schema.orders.status })
      .from(schema.orders)
      .where(eq(schema.orders.id, order.id))
    expect(after?.status).toBe("expired")

    // Nothing else is held in this database, so the watermark clears.
    expect((await readWatermark(kv)).kind).toBe("none")
  })
})
