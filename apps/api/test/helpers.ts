import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { PaymentRegistry, PromptPayProvider } from "@arthen/core"
import { createDb, type Db, schema } from "@arthen/db"
import { hashPassword } from "better-auth/crypto"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import type { Hono } from "hono"
import postgres from "postgres"
import { type AppEnv, createApp, type Deps } from "../src/app"
import { createAuth } from "../src/auth"
import { type Bindings, buildConfig } from "../src/env"
import { createNotifier } from "../src/notify"
import { createStorage } from "../src/r2"
import { adminRoutes } from "../src/routes/admin"
import { checkoutRoutes } from "../src/routes/checkout"
import { publicRoutes } from "../src/routes/public"

const BASE_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5439/brand_dev"

const TEST_DB = "brand_test_api"

const withDbName = (url: string, name: string): string => {
  const u = new URL(url)
  u.pathname = `/${name}`
  return u.toString()
}

export async function dbAvailable(): Promise<boolean> {
  const sql = postgres(BASE_URL, { max: 1, connect_timeout: 3 })
  try {
    await sql`SELECT 1`
    return true
  } catch {
    console.warn(
      `\n⚠ API tests SKIPPED — no Postgres at ${new URL(BASE_URL).host}. Run \`pnpm db:up\` first.\n`,
    )
    return false
  } finally {
    await sql.end({ timeout: 1 })
  }
}

/**
 * In-memory KV. Honours the real `get` overloads — `"json"` parses, anything
 * else (including an options bag like `{ cacheTtl }`) returns the raw string.
 * The rate limiter stores JSON; the expiry watermark stores a bare timestamp.
 */
export function fakeKv(): KVNamespace {
  const store = new Map<string, string>()
  return {
    get: (key: string, typeOrOptions?: unknown) => {
      const value = store.get(key)
      if (value === undefined) return Promise.resolve(null)
      const type =
        typeof typeOrOptions === "string"
          ? typeOrOptions
          : ((typeOrOptions as { type?: string } | undefined)?.type ?? "text")
      return Promise.resolve(type === "json" ? JSON.parse(value) : value)
    },
    put: (key: string, value: string) => {
      store.set(key, value)
      return Promise.resolve()
    },
    delete: (key: string) => {
      store.delete(key)
      return Promise.resolve()
    },
  } as unknown as KVNamespace
}

interface FakeR2Object {
  buf: ArrayBuffer
  contentType: string
}

function fakeR2(): R2Bucket {
  const store = new Map<string, FakeR2Object>()
  const meta = (key: string, object: FakeR2Object) => ({
    key,
    size: object.buf.byteLength,
    httpMetadata: { contentType: object.contentType },
  })
  return {
    put: async (key: string, value: ArrayBuffer, options?: R2PutOptions) => {
      const metadata = options?.httpMetadata
      const contentType =
        metadata instanceof Headers ? metadata.get("content-type") : metadata?.contentType
      store.set(key, { buf: value, contentType: contentType ?? "application/octet-stream" })
      return {} as R2Object
    },
    get: (key: string) => {
      const object = store.get(key)
      if (!object) return Promise.resolve(null)
      return Promise.resolve({
        ...meta(key, object),
        body: new Blob([object.buf]).stream(),
      } as unknown as R2ObjectBody)
    },
    head: (key: string) => {
      const object = store.get(key)
      return Promise.resolve(object ? (meta(key, object) as unknown as R2Object) : null)
    },
    delete: (key: string) => {
      store.delete(key)
      return Promise.resolve()
    },
    list: (options?: R2ListOptions) => {
      const objects = [...store.entries()]
        .filter(([key]) => key.startsWith(options?.prefix ?? ""))
        .map(([key, object]) => meta(key, object))
      return Promise.resolve({ objects, truncated: false } as unknown as R2Objects)
    },
  } as unknown as R2Bucket
}

export interface TestApi {
  db: Db
  app: Hono<AppEnv>
  bindings: Bindings
  deps: Deps
  request(path: string, init?: RequestInit): Promise<Response>
  /** Settle everything routes handed to `waitUntil` (notifications, KV). */
  flush(): Promise<void>
  close(): Promise<void>
}

/**
 * Bindings that satisfy the production branch of apiEnvSchema. Values are
 * placeholders — they exist so a test can exercise production-only guards
 * (the two-factor gate) without a real production environment.
 */
export const PROD_BINDINGS: Record<string, string> = {
  ENVIRONMENT: "production",
  BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-000000",
  BETTER_AUTH_URL: "https://api.example.com",
  PROMPTPAY_ID: "0066000000000",
  PROMPTPAY_ACCOUNT_NAME: "TEST ACCOUNT",
  R2_ACCOUNT_ID: "test-account",
  R2_ACCESS_KEY_ID: "test-key",
  R2_SECRET_ACCESS_KEY: "test-secret",
  CDN_BASE_URL: "https://cdn.example.com",
  LINE_CHANNEL_ACCESS_TOKEN: "test-token",
  LINE_CHANNEL_SECRET: "test-secret",
  LINE_ADMIN_USER_ID: "test-user",
  RESEND_API_KEY: "test-key",
  RESEND_FROM: "orders@example.com",
  TURNSTILE_SECRET_KEY: "test-turnstile",
  STOREFRONT_URL: "http://localhost:3000",
  ADMIN_URL: "http://localhost:5173",
}

export async function setupTestApi(extraBindings: Record<string, string> = {}): Promise<TestApi> {
  const admin = postgres(withDbName(BASE_URL, "postgres"), { max: 1 })
  const exists = await admin`SELECT 1 FROM pg_database WHERE datname = ${TEST_DB}`
  if (exists.length === 0) await admin.unsafe(`CREATE DATABASE ${TEST_DB}`)
  await admin.end({ timeout: 1 })

  const url = withDbName(BASE_URL, TEST_DB)
  const reset = postgres(url, { max: 1 })
  await reset.unsafe(
    "DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;",
  )
  await reset.end({ timeout: 1 })

  const db = createDb(url, { max: 20 })
  const migrationsFolder = join(
    dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
    "..",
    "packages",
    "db",
    "migrations",
  )
  await migrate(db, { migrationsFolder })

  const bindings: Bindings = {
    HYPERDRIVE: { connectionString: url } as Hyperdrive,
    KV: fakeKv(),
    R2: fakeR2(),
    R2_PRIVATE: fakeR2(),
    ENVIRONMENT: "development",
    ...extraBindings,
  }
  // Build deps once against the test db; resolve() ignores per-request bindings.
  const config = buildConfig(bindings)
  const deps: Deps = {
    db,
    config,
    auth: createAuth(db, config),
    notifier: createNotifier(config, db),
    storage: createStorage(config),
    registry: new PaymentRegistry().register(
      new PromptPayProvider({ promptpayId: config.promptpayId }),
    ),
  }
  const pending: Promise<unknown>[] = []
  // No dispose: the shared test client must survive across requests (Node).
  const app = createApp(() => ({ deps }))
    .route("/v1", publicRoutes)
    .route("/v1", checkoutRoutes)
    .route("/v1/admin", adminRoutes)

  return {
    db,
    app,
    bindings,
    deps,
    request: (path, init) =>
      Promise.resolve(
        app.request(
          path,
          {
            ...init,
            headers: { origin: "http://localhost:3000", ...(init?.headers ?? {}) },
          },
          bindings,
          // Minimal ExecutionContext for waitUntil in routes.
          {
            waitUntil: (p: Promise<unknown>) => {
              pending.push(p.catch(() => {}))
            },
            passThroughException: () => {},
          } as unknown as ExecutionContext,
        ),
      ),
    flush: async () => {
      await Promise.all(pending.splice(0))
    },
    close: async () => {
      await db.$client.end({ timeout: 2 })
    },
  }
}

export async function seedCatalog(
  db: Db,
  input: { quota?: number | null; price?: number } = {},
): Promise<{ productId: string; variantId: string; sku: string }> {
  const productRows = await db
    .insert(schema.products)
    .values({
      slug: `pants-${crypto.randomUUID().slice(0, 8)}`,
      name: "Test Pants",
      description: "Testing",
      sellingMode: "preorder",
      status: "active",
      priceMinor: input.price ?? 269000,
      shippingMinor: 5000,
    })
    .returning({ id: schema.products.id })
  const productId = productRows[0]?.id
  if (!productId) throw new Error("seed product failed")
  const sku = `TP-${crypto.randomUUID().slice(0, 6).toUpperCase()}`
  const variantRows = await db
    .insert(schema.variants)
    .values({ productId, sku, size: "M", quota: input.quota === undefined ? 10 : input.quota })
    .returning({ id: schema.variants.id })
  const variantId = variantRows[0]?.id
  if (!variantId) throw new Error("seed variant failed")
  return { productId, variantId, sku }
}

export async function createOwner(
  db: Db,
  email = "owner@test.local",
  password = "test-password-123",
): Promise<{ email: string; password: string }> {
  const id = crypto.randomUUID()
  await db
    .insert(schema.user)
    .values({ id, name: "Owner", email, emailVerified: true, role: "owner" })
  await db.insert(schema.account).values({
    id: crypto.randomUUID(),
    accountId: id,
    providerId: "credential",
    issuer: "local:credential", // Better Auth ≥1.7 credential issuer
    userId: id,
    password: await hashPassword(password),
  })
  return { email, password }
}

export async function signIn(api: TestApi, email: string, password: string): Promise<string> {
  const res = await api.request("/v1/admin/auth/sign-in/email", {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: "http://localhost:5173" },
    body: JSON.stringify({ email, password }),
  })
  if (res.status !== 200) {
    throw new Error(`sign-in failed: ${res.status} ${await res.text()}`)
  }
  const cookies = res.headers.getSetCookie?.() ?? [res.headers.get("set-cookie") ?? ""]
  return cookies.map((c) => c.split(";")[0]).join("; ")
}

export const checkoutBody = (variantId: string, qty = 1) => ({
  items: [{ variantId, qty }],
  email: "customer@example.com",
  phone: "0812345678",
  shippingAddress: {
    recipient: "Test Customer",
    phone: "0812345678",
    line1: "1 Test Road",
    subdistrict: "Khlong Toei",
    district: "Khlong Toei",
    province: "Bangkok",
    postalCode: "10110",
  },
})
