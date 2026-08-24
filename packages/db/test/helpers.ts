import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import postgres from "postgres"
import { createDb, type Db } from "../src/client"
import { loadRootEnv } from "../src/load-env"

loadRootEnv()

const BASE_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5439/brand_dev"

const TEST_DB = "brand_test"

const withDbName = (url: string, name: string): string => {
  const u = new URL(url)
  u.pathname = `/${name}`
  return u.toString()
}

/** True when a local Postgres answers; db suites no-op loudly otherwise. */
export async function dbAvailable(): Promise<boolean> {
  const sql = postgres(BASE_URL, { max: 1, connect_timeout: 3 })
  try {
    await sql`SELECT 1`
    return true
  } catch {
    console.warn(
      "\n⚠ DB tests SKIPPED — no Postgres at " +
        `${new URL(BASE_URL).host}. Start Docker Desktop and run \`pnpm db:up\` to enable them.\n`,
    )
    return false
  } finally {
    await sql.end({ timeout: 1 })
  }
}

export interface TestDb {
  db: Db
  url: string
  close(): Promise<void>
}

/** Fresh brand_test database with all migrations (functions included) applied. */
export async function setupTestDb(maxConnections = 60): Promise<TestDb> {
  const admin = postgres(withDbName(BASE_URL, "postgres"), { max: 1 })
  const exists = await admin`SELECT 1 FROM pg_database WHERE datname = ${TEST_DB}`
  if (exists.length === 0) {
    await admin.unsafe(`CREATE DATABASE ${TEST_DB}`)
  }
  await admin.end({ timeout: 1 })

  const url = withDbName(BASE_URL, TEST_DB)
  const reset = postgres(url, { max: 1 })
  // The migrator's ledger lives in the "drizzle" schema — drop it too, or a
  // later reset leaves an empty public schema with "already applied" markers.
  await reset.unsafe(
    "DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;",
  )
  await reset.end({ timeout: 1 })

  const db = createDb(url, { max: maxConnections })
  const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations")
  await migrate(db, { migrationsFolder })

  return {
    db,
    url,
    close: async () => {
      await db.$client.end({ timeout: 2 })
    },
  }
}

/** Minimal catalog fixture: one active product with one variant. */
export async function insertVariant(
  db: Db,
  input: { quota?: number | null; stock?: number; sellingMode?: "preorder" | "stocked" },
): Promise<{ productId: string; variantId: string }> {
  const { schema } = await import("../src/index")
  const productRows = await db
    .insert(schema.products)
    .values({
      slug: `test-product-${crypto.randomUUID().slice(0, 8)}`,
      name: "Test Product",
      description: "Test",
      sellingMode: input.sellingMode ?? "preorder",
      status: "active",
      priceMinor: 100000,
    })
    .returning({ id: schema.products.id })
  const productId = productRows[0]?.id
  if (!productId) throw new Error("fixture product failed")
  const variantRows = await db
    .insert(schema.variants)
    .values({
      productId,
      sku: `TEST-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      size: "M",
      quota: input.quota ?? null,
      stock: input.stock ?? 0,
    })
    .returning({ id: schema.variants.id })
  const variantId = variantRows[0]?.id
  if (!variantId) throw new Error("fixture variant failed")
  return { productId, variantId }
}
