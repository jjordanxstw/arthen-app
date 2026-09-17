import {
  customerReviewSchema,
  holdingUnlockSchema,
  productListQuerySchema,
  subscribeRequestSchema,
} from "@arthen/contracts"
import { AppError } from "@arthen/core"
import {
  createCustomerReview,
  getCollectionBySlug,
  getMaintenance,
  getMaintenancePasswordHash,
  getOrderByNumber,
  getOrderItems,
  getProductDetail,
  getPublishedPage,
  getSiteSettings,
  getVariantAvailabilityView,
  listActiveCollections,
  listActiveFaq,
  listProductCards,
  listPublishedPages,
  listPublishedReviews,
  reviewExistsForOrder,
  subscribe,
  toSiteView,
  unsubscribeByToken,
} from "@arthen/db"
import { zValidator } from "@hono/zod-validator"
import { verifyPassword } from "better-auth/crypto"
import { sql } from "drizzle-orm"
import { Hono } from "hono"
import type { AppEnv } from "../app"
import { rateLimit } from "../middleware/rate-limit"

export const publicRoutes = new Hono<AppEnv>()

/**
 * Liveness by default, readiness on request.
 *
 * `SELECT 1` used to run on every call, which meant an uptime monitor polling
 * once a minute held the Neon compute awake around the clock. The database
 * probe now needs `?db=1` — used by the deploy workflow and by anyone
 * diagnosing an outage, not by a heartbeat.
 */
publicRoutes.get(
  "/health",
  // The database probe is the one public call that wakes Postgres on purpose.
  // Capped per IP so it cannot be used to hold the Neon compute awake.
  rateLimit((c) => c.env.KV, {
    scope: "health-db",
    limit: 12,
    windowSeconds: 3600,
    key: (c) => (c.req.query("db") === "1" ? undefined : "skip"),
  }),
  async (c) => {
    if (c.req.query("db") !== "1") return c.json({ ok: true, db: "skipped" as const })
    try {
      await c.get("db").execute(sql`SELECT 1`)
      return c.json({ ok: true, db: "connected" as const })
    } catch (error) {
      console.error("health: db unreachable", error)
      return c.json({ ok: false, db: "error" as const }, 503)
    }
  },
)

/**
 * The way past the holding page.
 *
 * Rate limited per IP because it is the one unauthenticated password check on
 * the site, and answers a single boolean — the caller sets its own cookie, so
 * nothing about the shop leaks on a wrong guess.
 */
publicRoutes.post(
  "/holding/unlock",
  // A backstop against direct callers only. The storefront proxies this call,
  // so every visitor arrives from one egress address — the per-visitor cap
  // lives in the storefront route (allowUnlockAttempt), where the real IP is.
  rateLimit((c) => c.env.KV, { scope: "holding", limit: 60, windowSeconds: 600 }),
  zValidator("json", holdingUnlockSchema),
  async (c) => {
    const hash = await getMaintenancePasswordHash(c.get("db"))
    // No password set means there is no way in, not a way in for everyone.
    if (!hash) return c.json({ ok: false }, 401)
    const ok = await verifyPassword({ hash, password: c.req.valid("json").password })
    if (!ok) return c.json({ ok: false }, 401)
    // The token is what the cookie carries; the storefront checks it against
    // the KV mirror on every request, so a password change ends every preview.
    const { previewToken } = await getMaintenance(c.get("db"))
    return c.json({ ok: true, token: previewToken })
  },
)

publicRoutes.get("/site", async (c) => {
  const settings = await getSiteSettings(c.get("db"))
  if (!settings) throw new AppError("INTERNAL", "Site settings missing")
  return c.json(toSiteView(settings))
})

publicRoutes.get("/catalog/products", zValidator("query", productListQuerySchema), async (c) => {
  const result = await listProductCards(c.get("db"), c.req.valid("query"))
  return c.json(result)
})

publicRoutes.get("/catalog/products/:slug", async (c) => {
  const detail = await getProductDetail(c.get("db"), c.req.param("slug"))
  if (!detail) throw new AppError("NOT_FOUND", "Product not found")
  return c.json(detail)
})

publicRoutes.get("/catalog/collections", async (c) => {
  const rows = await listActiveCollections(c.get("db"))
  return c.json({
    items: rows.map((r) => ({
      slug: r.slug,
      name: r.name,
      description: r.description,
      heroKey: r.heroR2Key,
      releasedAt: r.releasedAt,
      seo: { title: r.seoTitle, description: r.seoDescription },
    })),
  })
})

publicRoutes.get("/catalog/collections/:slug", async (c) => {
  const row = await getCollectionBySlug(c.get("db"), c.req.param("slug"))
  if (!row) throw new AppError("NOT_FOUND", "Collection not found")
  return c.json({
    slug: row.slug,
    name: row.name,
    description: row.description,
    heroKey: row.heroR2Key,
    releasedAt: row.releasedAt,
    seo: { title: row.seoTitle, description: row.seoDescription },
  })
})

publicRoutes.get("/catalog/variants/:id/availability", async (c) => {
  const view = await getVariantAvailabilityView(c.get("db"), c.req.param("id"))
  if (!view) throw new AppError("NOT_FOUND", "Variant not found")
  return c.json(view)
})

publicRoutes.get("/pages/:slug", async (c) => {
  const page = await getPublishedPage(c.get("db"), c.req.param("slug"))
  if (!page) throw new AppError("NOT_FOUND", "Page not found")
  return c.json(page)
})

publicRoutes.get("/pages", async (c) => {
  const rows = await listPublishedPages(c.get("db"))
  return c.json({
    items: rows.map((r) => ({ slug: r.slug, updatedAt: r.updatedAt.toISOString() })),
  })
})

publicRoutes.get("/faq", async (c) => {
  return c.json({ items: await listActiveFaq(c.get("db")) })
})

publicRoutes.get("/reviews", async (c) => {
  const featuredOnly = c.req.query("featured") === "true"
  const productId = c.req.query("productId") || undefined
  const { summary, items } = await listPublishedReviews(c.get("db"), featuredOnly, productId)
  return c.json({ summary, items })
})

/**
 * Review link from the delivery email. The order's pay token is the
 * credential — the same capability that lets a customer pay and upload a
 * slip — so a sequential order number alone opens nothing. NOT_FOUND on
 * every failure, so probing reveals nothing either.
 */
async function requireReviewableOrder(
  db: Parameters<typeof getOrderByNumber>[0],
  orderNumber: string,
  token: string,
) {
  const order = await getOrderByNumber(db, orderNumber)
  const reviewable = order?.status === "delivered" || order?.status === "shipped"
  if (!order?.payToken || order.payToken !== token || !reviewable) {
    throw new AppError("NOT_FOUND", "No order matches that link")
  }
  return order
}

publicRoutes.get(
  "/reviews/context",
  rateLimit((c) => c.env.KV, { scope: "review-ctx", limit: 30, windowSeconds: 600 }),
  async (c) => {
    const db = c.get("db")
    const order = await requireReviewableOrder(
      db,
      c.req.query("order") ?? "",
      c.req.query("t") ?? "",
    )
    const [items, alreadyReviewed] = await Promise.all([
      getOrderItems(db, order.id),
      reviewExistsForOrder(db, order.id),
    ])
    return c.json({
      orderNumber: order.orderNumber,
      productName: items[0]?.productNameSnapshot ?? "",
      alreadyReviewed,
    })
  },
)

publicRoutes.post(
  "/reviews",
  rateLimit((c) => c.env.KV, { scope: "review", limit: 5, windowSeconds: 600 }),
  zValidator("json", customerReviewSchema),
  async (c) => {
    const db = c.get("db")
    const body = c.req.valid("json")
    const order = await requireReviewableOrder(db, body.orderNumber, body.token)
    if (await reviewExistsForOrder(db, order.id)) {
      throw new AppError("VALIDATION_ERROR", "This order already has a review")
    }
    const items = await getOrderItems(db, order.id)
    const row = await createCustomerReview(db, {
      orderId: order.id,
      email: order.email,
      variantId: items[0]?.variantId ?? null,
      authorName: body.authorName,
      rating: body.rating,
      title: body.title,
      body: body.body,
    })
    return c.json({ ok: true, id: row?.id }, 201)
  },
)

publicRoutes.post(
  "/subscribe",
  rateLimit((c) => c.env.KV, { scope: "subscribe", limit: 10, windowSeconds: 600 }),
  zValidator("json", subscribeRequestSchema),
  async (c) => {
    await subscribe(c.get("db"), c.req.valid("json"))
    return c.json({ ok: true }, 201)
  },
)

/**
 * One-click opt-out from an emailed link. Always answers ok: a token is a
 * capability, and telling a caller which tokens exist would leak the list.
 * PDPA requires this to work without a login.
 */
publicRoutes.get("/unsubscribe", async (c) => {
  const token = c.req.query("token")
  if (token) await unsubscribeByToken(c.get("db"), token)
  return c.json({ ok: true })
})
