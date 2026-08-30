import {
  adminNoteSchema,
  adminOrderListQuerySchema,
  bulkVariantUpdateSchema,
  collectionProductsSchema,
  collectionUpsertSchema,
  faqUpsertSchema,
  homeSectionUpsertSchema,
  inventoryAdjustSchema,
  mediaConfirmSchema,
  mediaPresignRequestSchema,
  mediaUpdateSchema,
  movementListQuerySchema,
  orderTransitionSchema,
  PROOF_MIME_TYPES,
  pageQuerySchema,
  pageUpsertSchema,
  productImagesReplaceSchema,
  productUpsertSchema,
  rejectProofSchema,
  reorderSchema,
  reviewUpsertSchema,
  shipOrderSchema,
  siteSettingsUpdateSchema,
  variantUpsertSchema,
} from "@arthen/contracts"
import {
  AppError,
  money,
  orderConfirmedEmail,
  orderShippedEmail,
  proofRejectedEmail,
} from "@arthen/core"
import {
  adjustInventory,
  allWaitlistRows,
  approveProof,
  bulkUpdateVariants,
  createCollection,
  createHomeSection,
  createProduct,
  createVariant,
  dashboardStats,
  deleteCollection,
  deleteFaq,
  deleteHomeSection,
  deleteMedia,
  deletePage,
  deleteReview,
  deleteVariant,
  duplicateProduct,
  getLatestPayment,
  getLatestProof,
  getOrderById,
  getOrderItems,
  getProductAdmin,
  getShipment,
  getSiteSettings,
  insertMedia,
  legalNextStatuses,
  listAllVariants,
  listAudit,
  listCollectionsAdmin,
  listFaqAdmin,
  listHomeSectionsAdmin,
  listMedia,
  listMovements,
  listOrders,
  listPagesAdmin,
  listProductsAdmin,
  listReviewsAdmin,
  listWaitlist,
  rejectProof,
  reorderFaq,
  reorderHomeSections,
  reorderProducts,
  replaceProductImages,
  schema,
  setAdminNote,
  setCollectionProducts,
  setProductStatus,
  shipOrder,
  transitionOrder,
  updateCollection,
  updateHomeSection,
  updateMediaAlt,
  updateProduct,
  updateSiteSettings,
  updateVariant,
  upsertFaq,
  upsertPage,
  upsertReview,
  waitlistSizeDistribution,
  writeAudit,
} from "@arthen/db"
import { zValidator } from "@hono/zod-validator"
import { eq, sql } from "drizzle-orm"
import { type Context, Hono } from "hono"
import { z } from "zod"
import type { AppEnv } from "../app"
import { requireAdmin } from "../auth"
import { csvResponse, toCsv } from "../csv"
import { clientIp, rateLimit } from "../middleware/rate-limit"
import { mediaKey } from "../r2"

export const adminRoutes = new Hono<AppEnv>()

// Better Auth handles /v1/admin/auth/* itself (sign-in rate limited).
adminRoutes.use(
  "/auth/sign-in/*",
  rateLimit((c) => c.env.KV, { scope: "login", limit: 10, windowSeconds: 900 }),
)
adminRoutes.on(["GET", "POST"], "/auth/*", (c) => c.get("auth").handler(c.req.raw))

// Everything below requires a signed-in owner/admin.
adminRoutes.use("*", requireAdmin)

function audit(
  c: Context<AppEnv>,
  action: string,
  entityType: string,
  entityId: string | undefined,
  before?: unknown,
  after?: unknown,
): void {
  const user = c.get("adminUser")
  c.executionCtx.waitUntil(
    writeAudit(c.get("db"), {
      actorId: user.id,
      actorEmail: user.email,
      action,
      entityType,
      entityId,
      before,
      after,
      ip: clientIp(c),
    }),
  )
}

// ── Stats ───────────────────────────────────────────────────────────

adminRoutes.get("/stats", async (c) => c.json(await dashboardStats(c.get("db"))))

// ── Products ────────────────────────────────────────────────────────

adminRoutes.get("/products", async (c) => c.json({ items: await listProductsAdmin(c.get("db")) }))

adminRoutes.get("/products/:id", async (c) =>
  c.json(await getProductAdmin(c.get("db"), c.req.param("id"))),
)

adminRoutes.post("/products", zValidator("json", productUpsertSchema), async (c) => {
  const row = await createProduct(c.get("db"), c.req.valid("json"))
  audit(c, "product.create", "product", row.id, undefined, row)
  return c.json(row, 201)
})

adminRoutes.patch("/products/:id", zValidator("json", productUpsertSchema), async (c) => {
  const id = c.req.param("id")
  const { product: before } = await getProductAdmin(c.get("db"), id)
  const row = await updateProduct(c.get("db"), id, c.req.valid("json"))
  audit(c, "product.update", "product", id, before, row)
  return c.json(row)
})

adminRoutes.post(
  "/products/:id/status",
  zValidator("json", z.object({ status: z.enum(["draft", "active", "archived"]) })),
  async (c) => {
    const id = c.req.param("id")
    const { product: before } = await getProductAdmin(c.get("db"), id)
    const row = await setProductStatus(c.get("db"), id, c.req.valid("json").status)
    audit(c, "product.status", "product", id, { status: before.status }, { status: row.status })
    return c.json(row)
  },
)

adminRoutes.post("/products/:id/duplicate", async (c) => {
  const row = await duplicateProduct(c.get("db"), c.req.param("id"))
  audit(c, "product.duplicate", "product", row.id, { sourceId: c.req.param("id") }, row)
  return c.json(row, 201)
})

adminRoutes.post("/products/reorder", zValidator("json", reorderSchema), async (c) => {
  await reorderProducts(c.get("db"), c.req.valid("json").ids)
  audit(c, "product.reorder", "product", undefined, undefined, c.req.valid("json"))
  return c.json({ ok: true })
})

adminRoutes.put(
  "/products/:id/images",
  zValidator("json", productImagesReplaceSchema),
  async (c) => {
    const id = c.req.param("id")
    await replaceProductImages(c.get("db"), id, c.req.valid("json").images)
    audit(c, "product.images", "product", id, undefined, c.req.valid("json"))
    return c.json({ ok: true })
  },
)

// ── Variants ────────────────────────────────────────────────────────

adminRoutes.post("/products/:id/variants", zValidator("json", variantUpsertSchema), async (c) => {
  const row = await createVariant(c.get("db"), c.req.param("id"), c.req.valid("json"))
  audit(c, "variant.create", "variant", row?.id, undefined, row)
  return c.json(row, 201)
})

adminRoutes.patch("/variants/:id", zValidator("json", variantUpsertSchema), async (c) => {
  const row = await updateVariant(c.get("db"), c.req.param("id"), c.req.valid("json"))
  audit(c, "variant.update", "variant", c.req.param("id"), undefined, row)
  return c.json(row)
})

adminRoutes.post("/variants/bulk", zValidator("json", bulkVariantUpdateSchema), async (c) => {
  await bulkUpdateVariants(c.get("db"), c.req.valid("json").updates)
  audit(c, "variant.bulk_update", "variant", undefined, undefined, c.req.valid("json"))
  return c.json({ ok: true })
})

adminRoutes.delete("/variants/:id", async (c) => {
  await deleteVariant(c.get("db"), c.req.param("id"))
  audit(c, "variant.delete", "variant", c.req.param("id"))
  return c.json({ ok: true })
})

// ── Collections ─────────────────────────────────────────────────────

adminRoutes.get("/collections", async (c) =>
  c.json({ items: await listCollectionsAdmin(c.get("db")) }),
)

adminRoutes.post("/collections", zValidator("json", collectionUpsertSchema), async (c) => {
  const row = await createCollection(c.get("db"), c.req.valid("json"))
  audit(c, "collection.create", "collection", row?.id, undefined, row)
  return c.json(row, 201)
})

adminRoutes.patch("/collections/:id", zValidator("json", collectionUpsertSchema), async (c) => {
  const row = await updateCollection(c.get("db"), c.req.param("id"), c.req.valid("json"))
  audit(c, "collection.update", "collection", c.req.param("id"), undefined, row)
  return c.json(row)
})

adminRoutes.delete("/collections/:id", async (c) => {
  await deleteCollection(c.get("db"), c.req.param("id"))
  audit(c, "collection.delete", "collection", c.req.param("id"))
  return c.json({ ok: true })
})

adminRoutes.put(
  "/collections/:id/products",
  zValidator("json", collectionProductsSchema),
  async (c) => {
    await setCollectionProducts(c.get("db"), c.req.param("id"), c.req.valid("json").productIds)
    audit(c, "collection.products", "collection", c.req.param("id"), undefined, c.req.valid("json"))
    return c.json({ ok: true })
  },
)

// ── Home sections ───────────────────────────────────────────────────

adminRoutes.get("/home-sections", async (c) =>
  c.json({ items: await listHomeSectionsAdmin(c.get("db")) }),
)

adminRoutes.post("/home-sections", zValidator("json", homeSectionUpsertSchema), async (c) => {
  const row = await createHomeSection(c.get("db"), c.req.valid("json"))
  audit(c, "home_section.create", "home_section", row?.id, undefined, row)
  return c.json(row, 201)
})

adminRoutes.patch("/home-sections/:id", zValidator("json", homeSectionUpsertSchema), async (c) => {
  const row = await updateHomeSection(c.get("db"), c.req.param("id"), c.req.valid("json"))
  audit(c, "home_section.update", "home_section", c.req.param("id"), undefined, row)
  return c.json(row)
})

adminRoutes.delete("/home-sections/:id", async (c) => {
  await deleteHomeSection(c.get("db"), c.req.param("id"))
  audit(c, "home_section.delete", "home_section", c.req.param("id"))
  return c.json({ ok: true })
})

adminRoutes.post("/home-sections/reorder", zValidator("json", reorderSchema), async (c) => {
  await reorderHomeSections(c.get("db"), c.req.valid("json").ids)
  audit(c, "home_section.reorder", "home_section", undefined, undefined, c.req.valid("json"))
  return c.json({ ok: true })
})

// ── Pages / FAQ / Reviews / Site ────────────────────────────────────

adminRoutes.get("/pages", async (c) => c.json({ items: await listPagesAdmin(c.get("db")) }))

adminRoutes.post("/pages", zValidator("json", pageUpsertSchema), async (c) => {
  const row = await upsertPage(c.get("db"), c.req.valid("json"))
  audit(c, "page.create", "page", row?.id, undefined, row)
  return c.json(row, 201)
})

adminRoutes.patch("/pages/:id", zValidator("json", pageUpsertSchema), async (c) => {
  const row = await upsertPage(c.get("db"), c.req.valid("json"), c.req.param("id"))
  audit(c, "page.update", "page", c.req.param("id"), undefined, row)
  return c.json(row)
})

adminRoutes.delete("/pages/:id", async (c) => {
  await deletePage(c.get("db"), c.req.param("id"))
  audit(c, "page.delete", "page", c.req.param("id"))
  return c.json({ ok: true })
})

adminRoutes.get("/faq", async (c) => c.json({ items: await listFaqAdmin(c.get("db")) }))

adminRoutes.post("/faq", zValidator("json", faqUpsertSchema), async (c) => {
  const row = await upsertFaq(c.get("db"), c.req.valid("json"))
  audit(c, "faq.create", "faq", row?.id, undefined, row)
  return c.json(row, 201)
})

adminRoutes.patch("/faq/:id", zValidator("json", faqUpsertSchema), async (c) => {
  const row = await upsertFaq(c.get("db"), c.req.valid("json"), c.req.param("id"))
  audit(c, "faq.update", "faq", c.req.param("id"), undefined, row)
  return c.json(row)
})

adminRoutes.delete("/faq/:id", async (c) => {
  await deleteFaq(c.get("db"), c.req.param("id"))
  audit(c, "faq.delete", "faq", c.req.param("id"))
  return c.json({ ok: true })
})

adminRoutes.post("/faq/reorder", zValidator("json", reorderSchema), async (c) => {
  await reorderFaq(c.get("db"), c.req.valid("json").ids)
  return c.json({ ok: true })
})

adminRoutes.get("/reviews", async (c) => c.json({ items: await listReviewsAdmin(c.get("db")) }))

adminRoutes.post("/reviews", zValidator("json", reviewUpsertSchema), async (c) => {
  const row = await upsertReview(c.get("db"), c.req.valid("json"))
  audit(c, "review.create", "review", row?.id, undefined, row)
  return c.json(row, 201)
})

adminRoutes.patch("/reviews/:id", zValidator("json", reviewUpsertSchema), async (c) => {
  const row = await upsertReview(c.get("db"), c.req.valid("json"), c.req.param("id"))
  audit(c, "review.update", "review", c.req.param("id"), undefined, row)
  return c.json(row)
})

adminRoutes.delete("/reviews/:id", async (c) => {
  await deleteReview(c.get("db"), c.req.param("id"))
  audit(c, "review.delete", "review", c.req.param("id"))
  return c.json({ ok: true })
})

adminRoutes.get("/site", async (c) => c.json(await getSiteSettings(c.get("db"))))

adminRoutes.patch("/site", zValidator("json", siteSettingsUpdateSchema), async (c) => {
  const before = await getSiteSettings(c.get("db"))
  const row = await updateSiteSettings(c.get("db"), c.req.valid("json"))
  audit(c, "site.update", "site_settings", "1", before, row)
  return c.json(row)
})

// ── Orders ──────────────────────────────────────────────────────────

adminRoutes.get("/orders", zValidator("query", adminOrderListQuerySchema), async (c) => {
  const q = c.req.valid("query")
  const { rows, total } = await listOrders(c.get("db"), {
    status: q.status,
    q: q.q,
    from: q.from ? new Date(`${q.from}T00:00:00+07:00`) : undefined,
    to: q.to ? new Date(`${q.to}T23:59:59+07:00`) : undefined,
    page: q.page,
    pageSize: q.pageSize,
  })
  return c.json({
    items: rows.map((r) => ({
      id: r.id,
      orderNumber: r.orderNumber,
      status: r.status,
      email: r.email,
      total: money(r.totalMinor, r.currency),
      itemCount: r.itemCount,
      proofStatus: r.proofStatus,
      createdAt: r.createdAt.toISOString(),
      expiresAt: r.expiresAt?.toISOString() ?? null,
    })),
    total,
    page: q.page,
    pageSize: q.pageSize,
  })
})

adminRoutes.get("/orders/:id", async (c) => {
  const db = c.get("db")
  const order = await getOrderById(db, c.req.param("id"))
  if (!order) throw new AppError("NOT_FOUND", "Order not found")
  const [items, payment, shipment] = await Promise.all([
    getOrderItems(db, order.id),
    getLatestPayment(db, order.id),
    getShipment(db, order.id),
  ])
  const proof = payment ? await getLatestProof(db, payment.id) : null

  const history: { at: string; label: string; actor: string | null }[] = []
  history.push({ at: order.createdAt.toISOString(), label: "Order placed", actor: null })
  if (proof) {
    history.push({
      at: proof.uploadedAt.toISOString(),
      label: "Payment slip uploaded",
      actor: null,
    })
    if (proof.reviewedAt) {
      history.push({
        at: proof.reviewedAt.toISOString(),
        label:
          proof.status === "approved"
            ? "Slip approved"
            : `Slip rejected — ${proof.rejectReason ?? ""}`,
        actor: proof.reviewedBy,
      })
    }
  }
  if (order.confirmedAt)
    history.push({ at: order.confirmedAt.toISOString(), label: "Order confirmed", actor: null })
  if (order.shippedAt)
    history.push({ at: order.shippedAt.toISOString(), label: "Shipped", actor: null })
  if (order.cancelledAt)
    history.push({ at: order.cancelledAt.toISOString(), label: "Cancelled", actor: null })
  history.sort((a, b) => a.at.localeCompare(b.at))

  return c.json({
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    sellingMode: order.sellingMode,
    email: order.email,
    phone: order.phone,
    lineId: order.lineId,
    items: items.map((i) => ({
      sku: i.skuSnapshot,
      productName: i.productNameSnapshot,
      size: i.sizeSnapshot,
      color: i.colorSnapshot,
      imageKey: i.imageR2KeySnapshot,
      unitPrice: money(i.unitPriceMinor, order.currency),
      qty: i.qty,
    })),
    subtotal: money(order.subtotalMinor, order.currency),
    shipping: money(order.shippingMinor, order.currency),
    discount: money(order.discountMinor, order.currency),
    total: money(order.totalMinor, order.currency),
    shippingAddress: order.shippingAddress,
    customerHeightCm: order.customerHeightCm,
    customerWeightKg: order.customerWeightKg,
    note: order.note,
    adminNote: order.adminNote,
    createdAt: order.createdAt.toISOString(),
    expiresAt: order.expiresAt?.toISOString() ?? null,
    confirmedAt: order.confirmedAt?.toISOString() ?? null,
    shippedAt: order.shippedAt?.toISOString() ?? null,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    nextStatuses: legalNextStatuses(order.status, order.sellingMode),
    payment: payment
      ? {
          id: payment.id,
          provider: payment.provider,
          method: payment.method,
          amount: money(payment.amountMinor, payment.currency),
          status: payment.status,
        }
      : null,
    proof: proof
      ? {
          id: proof.id,
          status: proof.status,
          declaredAmount:
            proof.declaredAmountMinor !== null
              ? money(proof.declaredAmountMinor, order.currency)
              : null,
          paidAtDeclared: proof.paidAtDeclared?.toISOString() ?? null,
          uploadedAt: proof.uploadedAt.toISOString(),
          rejectReason: proof.rejectReason,
        }
      : null,
    shipment: shipment
      ? {
          carrier: shipment.carrier,
          trackingNumber: shipment.trackingNumber,
          trackingUrl: shipment.trackingUrl,
          status: shipment.status,
        }
      : null,
    history,
  })
})

/**
 * Slips stream through the Worker instead of a presigned URL: auth is checked
 * on every request, and nothing leaks a link that works without a session.
 * The public-bucket fallback covers objects from before the private split.
 */
adminRoutes.get("/orders/:id/proof", async (c) => {
  const db = c.get("db")
  const order = await getOrderById(db, c.req.param("id"))
  if (!order) throw new AppError("NOT_FOUND", "Order not found")
  const payment = await getLatestPayment(db, order.id)
  const proof = payment ? await getLatestProof(db, payment.id) : null
  if (!proof) throw new AppError("NOT_FOUND", "No payment slip on this order")

  const object = (await c.env.R2_PRIVATE.get(proof.r2Key)) ?? (await c.env.R2.get(proof.r2Key))
  if (object) {
    // Stored type is whatever the uploader declared. New uploads are checked
    // at submit; objects from before that check are served as opaque bytes
    // rather than trusted as, say, text/html on this origin.
    const stored = object.httpMetadata?.contentType ?? ""
    const contentType = (PROOF_MIME_TYPES as readonly string[]).includes(stored)
      ? stored
      : "application/octet-stream"
    return new Response(object.body, {
      headers: { "Content-Type": contentType, "Cache-Control": "private, no-store" },
    })
  }
  // Dev-seeded proofs are committed storefront fixtures, not R2 objects.
  if (!c.get("config").isProduction && proof.r2Key.startsWith("dev-seed/")) {
    const fixture = await fetch(`${c.get("config").STOREFRONT_URL}/dev-media/${proof.r2Key}`)
    if (fixture.ok) {
      return new Response(fixture.body, {
        headers: {
          "Content-Type": fixture.headers.get("content-type") ?? "application/octet-stream",
          "Cache-Control": "private, no-store",
        },
      })
    }
  }
  throw new AppError("NOT_FOUND", "Slip file missing from storage")
})

adminRoutes.post("/orders/:id/transition", zValidator("json", orderTransitionSchema), async (c) => {
  const { to } = c.req.valid("json")
  const result = await transitionOrder(c.get("db"), {
    orderId: c.req.param("id"),
    to,
    actorId: c.get("adminUser").id,
  })
  audit(c, "order.transition", "order", c.req.param("id"), { from: result.from }, { to: result.to })
  return c.json(result)
})

adminRoutes.post("/orders/:id/approve-proof", async (c) => {
  const db = c.get("db")
  const config = c.get("config")
  const { order } = await approveProof(db, {
    orderId: c.req.param("id"),
    reviewerId: c.get("adminUser").id,
  })
  audit(c, "order.approve_proof", "order", order.id, undefined, { status: "confirmed" })

  const shipDate = await estimatedShipDateFor(c, order.id)
  c.executionCtx.waitUntil(
    c.get("notifier").email({
      to: order.email,
      ...orderConfirmedEmail({
        orderNumber: order.orderNumber,
        estimatedShipDate: shipDate,
        orderUrl: `${config.STOREFRONT_URL}/order/${order.orderNumber}`,
      }),
    }),
  )
  return c.json({ ok: true, status: "confirmed" })
})

adminRoutes.post("/orders/:id/reject-proof", zValidator("json", rejectProofSchema), async (c) => {
  const { reason } = c.req.valid("json")
  const config = c.get("config")
  const { order } = await rejectProof(c.get("db"), {
    orderId: c.req.param("id"),
    reviewerId: c.get("adminUser").id,
    reason,
  })
  audit(c, "order.reject_proof", "order", order.id, undefined, { reason })
  c.executionCtx.waitUntil(
    c.get("notifier").email({
      to: order.email,
      ...proofRejectedEmail({
        orderNumber: order.orderNumber,
        reason,
        // The emailed link carries the pay token so it opens without a gate.
        payUrl: `${config.STOREFRONT_URL}/pay/${order.orderNumber}${order.payToken ? `?t=${order.payToken}` : ""}`,
      }),
    }),
  )
  return c.json({ ok: true, status: "pending_payment" })
})

adminRoutes.post("/orders/:id/ship", zValidator("json", shipOrderSchema), async (c) => {
  const body = c.req.valid("json")
  const db = c.get("db")
  const config = c.get("config")
  const order = await getOrderById(db, c.req.param("id"))
  if (!order) throw new AppError("NOT_FOUND", "Order not found")
  const { shipment } = await shipOrder(db, {
    orderId: order.id,
    carrier: body.carrier,
    trackingNumber: body.trackingNumber,
    trackingUrl: body.trackingUrl,
    packedPhotoKey: body.packedPhotoKey,
    actorId: c.get("adminUser").id,
  })
  audit(c, "order.ship", "order", order.id, undefined, body)
  c.executionCtx.waitUntil(
    c.get("notifier").email({
      to: order.email,
      ...orderShippedEmail({
        orderNumber: order.orderNumber,
        carrier: body.carrier,
        trackingNumber: body.trackingNumber,
        trackingUrl: body.trackingUrl ?? null,
        orderUrl: `${config.STOREFRONT_URL}/order/${order.orderNumber}`,
      }),
    }),
  )
  return c.json({ ok: true, shipment })
})

adminRoutes.patch("/orders/:id/note", zValidator("json", adminNoteSchema), async (c) => {
  await setAdminNote(c.get("db"), c.req.param("id"), c.req.valid("json").adminNote)
  return c.json({ ok: true })
})

async function estimatedShipDateFor(c: Context<AppEnv>, orderId: string): Promise<string | null> {
  const db = c.get("db")
  const rows = await db
    .select({ estimatedShipDate: schema.products.estimatedShipDate })
    .from(schema.orderItems)
    .innerJoin(schema.variants, eq(schema.variants.id, schema.orderItems.variantId))
    .innerJoin(schema.products, eq(schema.products.id, schema.variants.productId))
    .where(eq(schema.orderItems.orderId, orderId))
  return (
    rows
      .map((r) => r.estimatedShipDate)
      .filter((d): d is string => d !== null)
      .sort()
      .at(-1) ?? null
  )
}

// ── Inventory ───────────────────────────────────────────────────────

adminRoutes.get("/inventory", async (c) => {
  const rows = await listAllVariants(c.get("db"))
  return c.json({
    items: rows.map((r) => ({
      ...r.variant,
      productName: r.productName,
      sellingMode: r.sellingMode,
    })),
  })
})

adminRoutes.post("/inventory/adjust", zValidator("json", inventoryAdjustSchema), async (c) => {
  const body = c.req.valid("json")
  await adjustInventory(c.get("db"), { ...body, actorId: c.get("adminUser").id })
  audit(c, "inventory.adjust", "variant", body.variantId, undefined, body)
  return c.json({ ok: true })
})

adminRoutes.get("/inventory/movements", zValidator("query", movementListQuerySchema), async (c) => {
  const q = c.req.valid("query")
  const { rows, total } = await listMovements(c.get("db"), q)
  return c.json({
    items: rows.map((r) => ({
      ...r.movement,
      createdAt: r.movement.createdAt.toISOString(),
      sku: r.sku,
      size: r.size,
      productName: r.productName,
    })),
    total,
  })
})

// ── Media library ───────────────────────────────────────────────────

adminRoutes.get(
  "/media",
  zValidator("query", pageQuerySchema.extend({ q: z.string().optional() })),
  async (c) => {
    const q = c.req.valid("query")
    const { rows, total } = await listMedia(c.get("db"), q.q, q.page, q.pageSize)
    return c.json({ items: rows, total, page: q.page, pageSize: q.pageSize })
  },
)

adminRoutes.post("/media/presign", zValidator("json", mediaPresignRequestSchema), async (c) => {
  const body = c.req.valid("json")
  const key = mediaKey(body.filename)
  const uploadUrl = await c.get("storage").presignPut(key, body.mime, 900)
  return c.json({ uploadUrl, key, expiresInSeconds: 900 })
})

adminRoutes.post("/media", zValidator("json", mediaConfirmSchema), async (c) => {
  const body = c.req.valid("json")
  const row = await insertMedia(c.get("db"), {
    r2Key: body.key,
    filename: body.filename,
    mime: body.mime,
    sizeBytes: body.sizeBytes,
    width: body.width,
    height: body.height,
    alt: body.alt,
    uploadedBy: c.get("adminUser").id,
  })
  audit(c, "media.create", "media", row?.id, undefined, row)
  return c.json(row, 201)
})

adminRoutes.patch("/media/:id", zValidator("json", mediaUpdateSchema), async (c) => {
  const row = await updateMediaAlt(c.get("db"), c.req.param("id"), c.req.valid("json").alt)
  return c.json(row)
})

adminRoutes.get("/media/:id/usage", async (c) => {
  const db = c.get("db")
  const rows = await db
    .select({ r2Key: schema.media.r2Key })
    .from(schema.media)
    .where(eq(schema.media.id, c.req.param("id")))
  const key = rows[0]?.r2Key
  if (!key) throw new AppError("NOT_FOUND", "Media not found")

  const [inProducts, inCollections, settings, sections] = await Promise.all([
    db
      .select({ productId: schema.productImages.productId })
      .from(schema.productImages)
      .where(eq(schema.productImages.r2Key, key)),
    db
      .select({ slug: schema.collections.slug })
      .from(schema.collections)
      .where(eq(schema.collections.heroR2Key, key)),
    getSiteSettings(db),
    db
      .select({ id: schema.homeSections.id, type: schema.homeSections.type })
      .from(schema.homeSections)
      .where(sql`${schema.homeSections.content}::text LIKE ${`%${key}%`}`),
  ])
  const usage: string[] = []
  if (inProducts.length > 0) usage.push(`product images (${inProducts.length})`)
  for (const col of inCollections) usage.push(`collection "${col.slug}" hero`)
  if (settings?.ogImageR2Key === key) usage.push("default OG image")
  if (settings?.dbdBadgeR2Key === key) usage.push("DBD badge")
  for (const s of sections) usage.push(`home section (${s.type})`)
  return c.json({ key, usage })
})

adminRoutes.delete("/media/:id", async (c) => {
  const row = await deleteMedia(c.get("db"), c.req.param("id"))
  audit(c, "media.delete", "media", c.req.param("id"), row, undefined)
  return c.json({ ok: true })
})

// ── Waitlist / audit / exports ──────────────────────────────────────

adminRoutes.get("/waitlist", zValidator("query", pageQuerySchema), async (c) => {
  const q = c.req.valid("query")
  const [{ rows, total }, distribution] = await Promise.all([
    listWaitlist(c.get("db"), q.page, q.pageSize),
    waitlistSizeDistribution(c.get("db")),
  ])
  return c.json({ items: rows, total, distribution, page: q.page, pageSize: q.pageSize })
})

adminRoutes.get("/waitlist/export.csv", async (c) => {
  const rows = await allWaitlistRows(c.get("db"))
  const csv = toCsv(
    ["email", "line_id", "interested_size", "height_cm", "weight_kg", "source", "created_at"],
    rows.map((r) => [
      r.email,
      r.lineId,
      r.interestedSize,
      r.heightCm,
      r.weightKg,
      r.source,
      r.createdAt.toISOString(),
    ]),
  )
  return csvResponse("waitlist.csv", csv)
})

adminRoutes.get("/audit", zValidator("query", pageQuerySchema), async (c) => {
  const q = c.req.valid("query")
  const { rows, total } = await listAudit(c.get("db"), q.page, q.pageSize)
  return c.json({ items: rows, total, page: q.page, pageSize: q.pageSize })
})

adminRoutes.get("/export/orders.csv", async (c) => {
  const { rows } = await listOrders(c.get("db"), { page: 1, pageSize: 10_000 })
  const csv = toCsv(
    [
      "order_number",
      "status",
      "email",
      "phone",
      "items",
      "subtotal_thb",
      "shipping_thb",
      "total_thb",
      "province",
      "created_at",
      "confirmed_at",
    ],
    rows.map((r) => [
      r.orderNumber,
      r.status,
      r.email,
      r.phone,
      r.itemCount,
      (r.subtotalMinor / 100).toFixed(2),
      (r.shippingMinor / 100).toFixed(2),
      (r.totalMinor / 100).toFixed(2),
      r.shippingAddress.province,
      r.createdAt.toISOString(),
      r.confirmedAt?.toISOString() ?? "",
    ]),
  )
  audit(c, "orders.export", "order", undefined)
  return csvResponse("orders.csv", csv)
})
