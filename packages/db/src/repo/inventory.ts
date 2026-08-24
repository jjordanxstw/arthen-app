import { AppError } from "@arthen/core"
import { desc, eq, sql } from "drizzle-orm"
import type { Db, DbLike } from "../client"
import { inventoryMovements, products, variants } from "../schema"

export interface AdjustInput {
  variantId: string
  mode: "quota" | "stock"
  delta: number
  reason: "restock" | "adjust" | "return" | "damage"
  note?: string
  actorId: string
}

/**
 * Manual admin adjustment of quota capacity or stock on hand. The conditional
 * update keeps the table checks (claimed <= quota, reserved <= stock) intact;
 * a movement row is written in the same transaction — no exceptions.
 */
export async function adjustInventory(db: Db, input: AdjustInput) {
  return db.transaction(async (tx) => {
    const updated =
      input.mode === "quota"
        ? await tx.execute<{ id: string }>(
            sql`UPDATE variants
                SET quota = COALESCE(quota, 0) + ${input.delta}
                WHERE id = ${input.variantId}
                  AND COALESCE(quota, 0) + ${input.delta} >= claimed
                RETURNING id`,
          )
        : await tx.execute<{ id: string }>(
            sql`UPDATE variants
                SET stock = stock + ${input.delta}
                WHERE id = ${input.variantId}
                  AND stock + ${input.delta} >= reserved
                RETURNING id`,
          )
    if (updated.length === 0) {
      throw new AppError(
        "VALIDATION_ERROR",
        input.mode === "quota"
          ? "Quota cannot go below the units already claimed"
          : "Stock cannot go below the units currently reserved",
      )
    }
    await tx.insert(inventoryMovements).values({
      variantId: input.variantId,
      delta: input.delta,
      mode: input.mode,
      reason: input.reason,
      refType: "manual",
      actorId: input.actorId,
      note: input.note ?? null,
    })
  })
}

export async function listMovements(
  db: DbLike,
  filter: { variantId?: string; page: number; pageSize: number },
) {
  const where = filter.variantId ? eq(inventoryMovements.variantId, filter.variantId) : undefined
  const [rows, total] = await Promise.all([
    db
      .select({
        movement: inventoryMovements,
        sku: variants.sku,
        size: variants.size,
        productName: products.name,
      })
      .from(inventoryMovements)
      .innerJoin(variants, eq(variants.id, inventoryMovements.variantId))
      .innerJoin(products, eq(products.id, variants.productId))
      .where(where)
      .orderBy(desc(inventoryMovements.createdAt))
      .limit(filter.pageSize)
      .offset((filter.page - 1) * filter.pageSize),
    db.select({ count: sql<number>`count(*)::int` }).from(inventoryMovements).where(where),
  ])
  return { rows, total: total[0]?.count ?? 0 }
}

/** Every variant with its product, for the admin inventory table. */
export async function listAllVariants(db: DbLike) {
  return db
    .select({ variant: variants, productName: products.name, sellingMode: products.sellingMode })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .orderBy(products.sortOrder, variants.sortOrder)
}
