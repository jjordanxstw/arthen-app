import { sql } from "drizzle-orm"
import type { DbLike } from "../client"

/**
 * Tables included in the nightly JSON backup, in restore-friendly order
 * (parents before children). Auth tables included — losing admin accounts
 * at 2am is not an option.
 */
export const BACKUP_TABLES = [
  "user",
  "session",
  "account",
  "two_factor",
  "verification",
  "site_settings",
  "products",
  "variants",
  "product_images",
  "collections",
  "collection_products",
  "holding_notes",
  "faq_items",
  "pages",
  "reviews",
  "orders",
  "order_items",
  "reservations",
  "order_counters",
  "payments",
  "payment_proofs",
  "processed_events",
  "shipments",
  "inventory_movements",
  "subscribers",
  "discounts",
  "discount_redemptions",
  "refunds",
  "notifications",
  "admin_actions",
  "media",
] as const

export interface BackupPayload {
  takenAt: string
  tables: Record<string, unknown[]>
}

export async function exportAllTables(db: DbLike, now: Date = new Date()): Promise<BackupPayload> {
  const tables: Record<string, unknown[]> = {}
  for (const table of BACKUP_TABLES) {
    const rows = await db.execute(sql`SELECT * FROM ${sql.identifier(table)}`)
    tables[table] = [...rows]
  }
  return { takenAt: now.toISOString(), tables }
}
