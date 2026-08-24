import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { schema } from "../src/index"
import { claimQuota, releaseQuota } from "../src/sql"
import { dbAvailable, insertVariant, setupTestDb, type TestDb } from "./helpers"

const available = await dbAvailable()

describe.runIf(available)("claim_quota under concurrency", () => {
  let t: TestDb

  beforeAll(async () => {
    t = await setupTestDb(60)
  })
  afterAll(async () => {
    await t.close()
  })

  it("50 concurrent claims on quota 10 → exactly 10 succeed", async () => {
    const { variantId } = await insertVariant(t.db, { quota: 10 })

    const results = await Promise.all(
      Array.from({ length: 50 }, () => claimQuota(t.db, variantId, 1)),
    )
    const wins = results.filter(Boolean).length
    expect(wins).toBe(10)

    const rows = await t.db
      .select({ claimed: schema.variants.claimed, quota: schema.variants.quota })
      .from(schema.variants)
      .where(eq(schema.variants.id, variantId))
    expect(rows[0]?.claimed).toBe(10)
  })

  it("multi-quantity claims never oversell the remaining quota", async () => {
    const { variantId } = await insertVariant(t.db, { quota: 5 })
    // 10 concurrent claims of 2: at most 2 can win (4 units), never 3 (6 > 5).
    const results = await Promise.all(
      Array.from({ length: 10 }, () => claimQuota(t.db, variantId, 2)),
    )
    expect(results.filter(Boolean).length).toBe(2)
    const rows = await t.db
      .select({ claimed: schema.variants.claimed })
      .from(schema.variants)
      .where(eq(schema.variants.id, variantId))
    expect(rows[0]?.claimed).toBe(4)
  })

  it("null quota means unlimited; zero/negative quantities are rejected", async () => {
    const { variantId } = await insertVariant(t.db, { quota: null })
    expect(await claimQuota(t.db, variantId, 3)).toBe(true)
    expect(await claimQuota(t.db, variantId, 0)).toBe(false)
    expect(await claimQuota(t.db, variantId, -2)).toBe(false)
  })

  it("release_quota returns capacity and never goes negative", async () => {
    const { variantId } = await insertVariant(t.db, { quota: 10 })
    await claimQuota(t.db, variantId, 4)
    await releaseQuota(t.db, variantId, 4)
    const rows = await t.db
      .select({ claimed: schema.variants.claimed })
      .from(schema.variants)
      .where(eq(schema.variants.id, variantId))
    expect(rows[0]?.claimed).toBe(0)
    await releaseQuota(t.db, variantId, 99)
    const after = await t.db
      .select({ claimed: schema.variants.claimed })
      .from(schema.variants)
      .where(eq(schema.variants.id, variantId))
    expect(after[0]?.claimed).toBe(0)
  })
})
