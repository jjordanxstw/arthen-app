import { productListQuerySchema, waitlistRequestSchema } from "@arthen/contracts"
import { AppError } from "@arthen/core"
import {
  getCollectionBySlug,
  getProductDetail,
  getPublishedPage,
  getSiteSettings,
  getVariantAvailabilityView,
  listActiveCollections,
  listActiveFaq,
  listProductCards,
  listPublishedReviews,
  resolveHomeSections,
  toSiteView,
  upsertWaitlist,
} from "@arthen/db"
import { zValidator } from "@hono/zod-validator"
import { sql } from "drizzle-orm"
import { Hono } from "hono"
import type { AppEnv } from "../app"
import { rateLimit } from "../middleware/rate-limit"

export const publicRoutes = new Hono<AppEnv>()

publicRoutes.get("/health", async (c) => {
  try {
    await c.get("db").execute(sql`SELECT 1`)
    return c.json({ ok: true, db: "connected" as const })
  } catch (error) {
    console.error("health: db unreachable", error)
    return c.json({ ok: false, db: "error" as const }, 503)
  }
})

publicRoutes.get("/site", async (c) => {
  const settings = await getSiteSettings(c.get("db"))
  if (!settings) throw new AppError("INTERNAL", "Site settings missing")
  return c.json(toSiteView(settings))
})

publicRoutes.get("/home", async (c) => {
  const sections = await resolveHomeSections(c.get("db"))
  return c.json({ sections })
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

publicRoutes.get("/faq", async (c) => {
  return c.json({ items: await listActiveFaq(c.get("db")) })
})

publicRoutes.get("/reviews", async (c) => {
  const featuredOnly = c.req.query("featured") === "true"
  const { summary, items } = await listPublishedReviews(c.get("db"), featuredOnly)
  return c.json({ summary, items })
})

publicRoutes.post(
  "/waitlist",
  rateLimit((c) => c.env.KV, { scope: "waitlist", limit: 10, windowSeconds: 600 }),
  zValidator("json", waitlistRequestSchema),
  async (c) => {
    await upsertWaitlist(c.get("db"), c.req.valid("json"))
    return c.json({ ok: true }, 201)
  },
)
