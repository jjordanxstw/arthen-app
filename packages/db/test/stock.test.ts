import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { schema } from "../src/index"
import { reserveStock } from "../src/sql"
import { dbAvailable, insertVariant, setupTestDb, type TestDb } from "./helpers"

const available = await dbAvailable()

describe.runIf(available)("reserve_stock under concurrency", () => {
  let t: TestDb

  beforeAll(async () => {
    t = await setupTestDb(60)
  })
  afterAll(async () => {
    await t.close()
  })

  it("200 concurrent reserves on stock 10 → exactly 10 succeed", async () => {
    const { variantId } = await insertVariant(t.db, { stock: 10, sellingMode: "stocked" })

    const results = await Promise.all(
      Array.from({ length: 200 }, () => reserveStock(t.db, variantId, 1)),
    )
    expect(results.filter(Boolean).length).toBe(10)

    const rows = await t.db
      .select({ reserved: schema.variants.reserved, stock: schema.variants.stock })
      .from(schema.variants)
      .where(eq(schema.variants.id, variantId))
    expect(rows[0]?.reserved).toBe(10)
    expect(rows[0]?.stock).toBe(10) // reserving holds units; it does not remove them
  })

  it("respects already-reserved units", async () => {
    const { variantId } = await insertVariant(t.db, { stock: 5, sellingMode: "stocked" })
    expect(await reserveStock(t.db, variantId, 4)).toBe(true)
    expect(await reserveStock(t.db, variantId, 2)).toBe(false) // only 1 left
    expect(await reserveStock(t.db, variantId, 1)).toBe(true)
    expect(await reserveStock(t.db, variantId, 1)).toBe(false)
  })
})
