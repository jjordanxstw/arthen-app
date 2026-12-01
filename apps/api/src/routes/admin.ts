import {
  adminCreateOrderSchema,
  adminNoteSchema,
  adminOrderListQuerySchema,
  bulkTransitionSchema,
  bulkVariantUpdateSchema,
  collectionProductsSchema,
  collectionUpsertSchema,
  customerListQuerySchema,
  discountUpsertSchema,
  faqUpsertSchema,
  holdingNoteUpsertSchema,
  inventoryAdjustSchema,
  inventoryImportSchema,
  maintenanceUpdateSchema,
  manualPaymentSchema,
  mediaConfirmSchema,
  mediaPresignRequestSchema,
  mediaUpdateSchema,
  movementListQuerySchema,
  orderTransitionSchema,
  PROOF_MIME_TYPES,
  pageQuerySchema,
  pageUpsertSchema,
  paymentLedgerQuerySchema,
  productImagesReplaceSchema,
  productUpsertSchema,
  refundCreateSchema,
  rejectProofSchema,
  reorderSchema,
  reviewUpsertSchema,
  shipOrderSchema,
  siteSettingsUpdateSchema,
  staffCreateSchema,
  staffPasswordSchema,
  staffRoleUpdateSchema,
  subscriberListQuerySchema,
  variantUpsertSchema,
} from "@arthen/contracts"
import {
  AppError,
  money,
  orderCancelledAfterRejectionEmail,
  orderConfirmedEmail,
  orderShippedEmail,
  proofRejectedEmail,
  reviewRequestEmail,
} from "@arthen/core"
import {
  adjustInventory,
  allSubscriberRows,
  approveProof,
  bulkUpdateVariants,
  confirmLatePayment,
  countRejectedProofs,
  createCollection,
  createOrder,
  createProduct,
  createStaff,
  createVariant,
  dashboardStats,
  deleteCollection,
  deleteDiscount,
  deleteFaq,
  deleteHoldingNote,
  deleteMedia,
  deletePage,
  deleteReview,
  deleteSubscriber,
  deleteVariant,
  discountUsage,
  duplicateProduct,
  getCustomer,
  getLatestPayment,
  getLatestProof,
  getMaintenanceAdmin,
  getNotification,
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
  listCustomers,
  listDiscounts,
  listFaqAdmin,
  listHoldingNotesAdmin,
  listMedia,
  listMovements,
  listNotificationsForOrder,
  listOrders,
  listPagesAdmin,
  listPaymentLedger,
  listProductsAdmin,
  listRefunds,
  listReviewsAdmin,
  listStaff,
  listSubscribers,
  markOrderPaidManually,
  recordRefund,
  refundedSoFar,
  rejectProof,
  removeStaff,
  reorderFaq,
  reorderProducts,
  replaceProductImages,
  resetStaffTwoFactor,
  revokeStaffSessions,
  schema,
  setAdminNote,
  setCollectionProducts,
  setProductStatus,
  setStaffPassword,
  setStaffRole,
  setSubscriberStatus,
  shipOrder,
  subscriberStats,
  transitionOrder,
  updateCollection,
  updateMaintenance,
  updateMediaAlt,
  updateProduct,
  updateSiteSettings,
  updateVariant,
  upsertDiscount,
  upsertFaq,
  upsertHoldingNote,
  upsertPage,
  upsertReview,
  writeAudit,
} from "@arthen/db"
import { zValidator } from "@hono/zod-validator"
import { hashPassword } from "better-auth/crypto"
import { eq } from "drizzle-orm"
import { type Context, Hono } from "hono"
import { z } from "zod"
import type { AppEnv } from "../app"
import { requireAdmin, requireOwner } from "../auth"
import { csvResponse, toCsv } from "../csv"
import { armWatermark } from "../expiry"
import { syncHolding } from "../holding"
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

/**
 * Nothing may hold an admin answer back.
 *
 * The admin writes and then rereads, so a stale answer does not look stale —
 * it looks like the write was lost. Hyperdrive's SQL cache did exactly that in
 * production (a switch saved, then snapped back to where it had been) and is
 * now off for this database; this header shuts the same door on every cache
 * between the Worker and the browser, which no deploy or rebuilt Hyperdrive
 * config can reopen by accident.
 */
adminRoutes.use("*", async (c, next) => {
  await next()
  // A route that has already said how it may be held keeps its own answer —
  // the proof stream says `private, no-store`, which is stricter than this.
  if (!c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store")
})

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
  // The holding page carries the FAQ, so its mirror is stale until we say so.
  c.executionCtx.waitUntil(syncHolding(c.env.KV, c.get("db")))
  return c.json(row, 201)
})

adminRoutes.patch("/faq/:id", zValidator("json", faqUpsertSchema), async (c) => {
  const row = await upsertFaq(c.get("db"), c.req.valid("json"), c.req.param("id"))
  audit(c, "faq.update", "faq", c.req.param("id"), undefined, row)
  c.executionCtx.waitUntil(syncHolding(c.env.KV, c.get("db")))
  return c.json(row)
})

adminRoutes.delete("/faq/:id", async (c) => {
  await deleteFaq(c.get("db"), c.req.param("id"))
  audit(c, "faq.delete", "faq", c.req.param("id"))
  c.executionCtx.waitUntil(syncHolding(c.env.KV, c.get("db")))
  return c.json({ ok: true })
})

adminRoutes.post("/faq/reorder", zValidator("json", reorderSchema), async (c) => {
  await reorderFaq(c.get("db"), c.req.valid("json").ids)
  c.executionCtx.waitUntil(syncHolding(c.env.KV, c.get("db")))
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
  // Brand name and socials show on the holding page too.
  c.executionCtx.waitUntil(syncHolding(c.env.KV, c.get("db")))
  return c.json(row)
})

// ── Maintenance / holding page ──────────────────────────────────────

adminRoutes.get("/maintenance", async (c) =>
  c.json({
    ...(await getMaintenanceAdmin(c.get("db"))),
    notes: await listHoldingNotesAdmin(c.get("db")),
  }),
)

adminRoutes.patch("/maintenance", zValidator("json", maintenanceUpdateSchema), async (c) => {
  const { password, ...rest } = c.req.valid("json")
  const before = await getMaintenanceAdmin(c.get("db"))
  // An empty string clears the password; omitting the field leaves it alone.
  const passwordHash =
    password === undefined ? undefined : password === "" ? null : await hashPassword(password)
  await updateMaintenance(c.get("db"), { ...rest, passwordHash })
  const after = await getMaintenanceAdmin(c.get("db"))
  // Audit that the password changed, never the password itself.
  audit(c, "maintenance.update", "site_settings", "1", before, {
    ...after,
    passwordChanged: password !== undefined,
  })
  await syncHolding(c.env.KV, c.get("db"))
  return c.json(after)
})

adminRoutes.post("/maintenance/notes", zValidator("json", holdingNoteUpsertSchema), async (c) => {
  const row = await upsertHoldingNote(c.get("db"), c.req.valid("json"))
  audit(c, "holding_note.create", "holding_note", row?.id, undefined, row)
  c.executionCtx.waitUntil(syncHolding(c.env.KV, c.get("db")))
  return c.json(row, 201)
})

adminRoutes.patch(
  "/maintenance/notes/:id",
  zValidator("json", holdingNoteUpsertSchema),
  async (c) => {
    const id = c.req.param("id")
    const row = await upsertHoldingNote(c.get("db"), c.req.valid("json"), id)
    if (!row) throw new AppError("NOT_FOUND", "Note not found")
    audit(c, "holding_note.update", "holding_note", id, undefined, row)
    c.executionCtx.waitUntil(syncHolding(c.env.KV, c.get("db")))
    return c.json(row)
  },
)

adminRoutes.delete("/maintenance/notes/:id", async (c) => {
  const row = await deleteHoldingNote(c.get("db"), c.req.param("id"))
  if (!row) throw new AppError("NOT_FOUND", "Note not found")
  audit(c, "holding_note.delete", "holding_note", c.req.param("id"), row)
  c.executionCtx.waitUntil(syncHolding(c.env.KV, c.get("db")))
  return c.json({ ok: true })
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

// ── Bulk ────────────────────────────────────────────────────────────
// Registered ahead of the `/orders/:id/*` routes: Hono matches in order,
// and `:id` would otherwise swallow the literal `bulk` segment.

/**
 * Best-effort per row: one order that cannot make the transition does not
 * stop the others, and the response names each failure so nothing is silent.
 */
adminRoutes.post("/orders/bulk/transition", zValidator("json", bulkTransitionSchema), async (c) => {
  const { ids, to } = c.req.valid("json")
  const db = c.get("db")
  const failed: { id: string; error: string }[] = []
  for (const id of ids) {
    try {
      await transitionOrder(db, { orderId: id, to, actorId: c.get("adminUser").id })
    } catch (error) {
      failed.push({ id, error: error instanceof Error ? error.message : String(error) })
    }
  }
  audit(c, "order.bulk_transition", "order", undefined, undefined, {
    to,
    done: ids.length - failed.length,
    failed,
  })
  return c.json({ done: ids.length - failed.length, failed })
})

adminRoutes.get("/orders/:id", async (c) => {
  const db = c.get("db")
  const order = await getOrderById(db, c.req.param("id"))
  if (!order) throw new AppError("NOT_FOUND", "Order not found")
  const [items, payment, shipment, refunds, refundedTotal, sent] = await Promise.all([
    getOrderItems(db, order.id),
    getLatestPayment(db, order.id),
    getShipment(db, order.id),
    listRefunds(db, order.id),
    refundedSoFar(db, order.id),
    listNotificationsForOrder(db, order.id),
  ])
  const [proof, proofRejections] = payment
    ? await Promise.all([getLatestProof(db, payment.id), countRejectedProofs(db, payment.id)])
    : [null, 0]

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
    history.push({
      at: order.confirmedAt.toISOString(),
      label: payment?.manualReference
        ? `Order confirmed by hand — ${payment.manualReference}`
        : "Order confirmed",
      actor: null,
    })
  if (order.shippedAt)
    history.push({ at: order.shippedAt.toISOString(), label: "Shipped", actor: null })
  if (order.cancelledAt)
    history.push({ at: order.cancelledAt.toISOString(), label: "Cancelled", actor: null })
  for (const r of refunds) {
    history.push({
      at: r.createdAt.toISOString(),
      label: `Refunded ${(r.amountMinor / 100).toLocaleString("en-US")} — ${r.reason}`,
      actor: r.createdBy,
    })
  }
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
          manualReference: payment.manualReference,
        }
      : null,
    proofRejections,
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
    refunds: refunds.map((r) => ({
      id: r.id,
      amount: money(r.amountMinor, order.currency),
      reason: r.reason,
      transferRef: r.transferRef,
      restocked: r.restocked,
      closesOrder: r.closesOrder,
      createdAt: r.createdAt.toISOString(),
    })),
    refundedTotal: money(refundedTotal, order.currency),
    notifications: sent.map((n) => ({
      id: n.id,
      channel: n.channel,
      template: n.template,
      recipient: n.recipient,
      subject: n.subject,
      status: n.status,
      error: n.error,
      resendOf: n.resendOf,
      createdAt: n.createdAt.toISOString(),
    })),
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
      // nosniff and a sandboxed default-src 'none' CSP come from
      // securityHeaders, on this response as on every other.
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

  // Delivered is the moment to ask for a review: the parcel is in their hands
  // and the link carries the order's own token, so no account is needed.
  if (to === "delivered") {
    const db = c.get("db")
    const config = c.get("config")
    const order = await getOrderById(db, c.req.param("id"))
    if (order?.payToken) {
      const items = await getOrderItems(db, order.id)
      const productName = items[0]?.productNameSnapshot ?? "order"
      c.executionCtx.waitUntil(
        c.get("notifier").email(
          {
            to: order.email,
            ...reviewRequestEmail({
              orderNumber: order.orderNumber,
              productName,
              reviewUrl: `${config.STOREFRONT_URL}/review/${order.orderNumber}?t=${order.payToken}`,
            }),
          },
          { template: "review.request", orderId: order.id },
        ),
      )
    }
  }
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
    c.get("notifier").email(
      {
        to: order.email,
        ...orderConfirmedEmail({
          orderNumber: order.orderNumber,
          estimatedShipDate: shipDate,
          orderUrl: `${config.STOREFRONT_URL}/order/${order.orderNumber}`,
        }),
      },
      { template: "order.confirmed", orderId: order.id },
    ),
  )
  return c.json({ ok: true, status: "confirmed" })
})

adminRoutes.post("/orders/:id/reject-proof", zValidator("json", rejectProofSchema), async (c) => {
  const { reason } = c.req.valid("json")
  const config = c.get("config")
  const result = await rejectProof(c.get("db"), {
    orderId: c.req.param("id"),
    reviewerId: c.get("adminUser").id,
    reason,
    reuploadMinutes: config.RESERVATION_TTL_MINUTES,
  })
  const { order } = result

  if (result.outcome === "cancelled") {
    audit(c, "order.reject_proof", "order", order.id, undefined, { reason, cancelled: true })
    c.executionCtx.waitUntil(
      c.get("notifier").email(
        {
          to: order.email,
          ...orderCancelledAfterRejectionEmail({ orderNumber: order.orderNumber, reason }),
        },
        { template: "order.cancelled_rejected", orderId: order.id },
      ),
    )
    return c.json({ ok: true, status: "cancelled" })
  }

  // Rejection restarts the payment window, so the hold falls due at a new time.
  c.executionCtx.waitUntil(armWatermark(c.env.KV, result.newExpiry))
  audit(c, "order.reject_proof", "order", order.id, undefined, { reason })
  c.executionCtx.waitUntil(
    c.get("notifier").email(
      {
        to: order.email,
        ...proofRejectedEmail({
          orderNumber: order.orderNumber,
          reason,
          // The emailed link carries the pay token so it opens without a gate.
          payUrl: `${config.STOREFRONT_URL}/pay/${order.orderNumber}${order.payToken ? `?t=${order.payToken}` : ""}`,
          retryMinutes: config.RESERVATION_TTL_MINUTES,
        }),
      },
      { template: "proof.rejected", orderId: order.id },
    ),
  )
  return c.json({ ok: true, status: "pending_payment" })
})

/** The same confirmation email an approved slip sends. */
async function emailOrderConfirmed(
  c: Context<AppEnv>,
  order: { id: string; email: string; orderNumber: string },
) {
  const config = c.get("config")
  const shipDate = await estimatedShipDateFor(c, order.id)
  c.executionCtx.waitUntil(
    c.get("notifier").email(
      {
        to: order.email,
        ...orderConfirmedEmail({
          orderNumber: order.orderNumber,
          estimatedShipDate: shipDate,
          orderUrl: `${config.STOREFRONT_URL}/order/${order.orderNumber}`,
        }),
      },
      { template: "order.confirmed", orderId: order.id },
    ),
  )
}

/**
 * Money arrived but no slip did. The owner saw the transfer in the bank app
 * and confirms the order from here, recording what the bank showed.
 */
adminRoutes.post("/orders/:id/mark-paid", zValidator("json", manualPaymentSchema), async (c) => {
  const { reference } = c.req.valid("json")
  const db = c.get("db")
  const current = await getOrderById(db, c.req.param("id"))
  if (!current) throw new AppError("NOT_FOUND", "Order not found")
  if (current.status !== "pending_payment") {
    throw new AppError(
      "INVALID_TRANSITION",
      current.status === "payment_submitted"
        ? "This order has a slip waiting: approve it instead"
        : current.status === "expired"
          ? "This order has expired: use Confirm late payment"
          : "Only an order awaiting payment can be marked as paid",
    )
  }
  const { order } = await markOrderPaidManually(db, {
    orderId: current.id,
    actorId: c.get("adminUser").id,
    reference,
  })
  audit(c, "order.mark_paid", "order", order.id, undefined, { status: "confirmed", reference })
  await emailOrderConfirmed(c, order)
  return c.json({ ok: true, status: "confirmed" })
})

/** A transfer that arrived after the order expired: win the stock back, then confirm. */
adminRoutes.post("/orders/:id/confirm-late", zValidator("json", manualPaymentSchema), async (c) => {
  const { reference } = c.req.valid("json")
  const { order } = await confirmLatePayment(c.get("db"), {
    orderId: c.req.param("id"),
    actorId: c.get("adminUser").id,
    reference,
  })
  audit(
    c,
    "order.confirm_late",
    "order",
    order.id,
    { status: "expired" },
    {
      status: "confirmed",
      reference,
    },
  )
  await emailOrderConfirmed(c, order)
  return c.json({ ok: true, status: "confirmed" })
})

// ── Payments ledger ─────────────────────────────────────────────────

/** Every payment, searchable by amount and time, to tick off bank notifications. */
adminRoutes.get("/payments", zValidator("query", paymentLedgerQuerySchema), async (c) => {
  const q = c.req.valid("query")
  const { rows, total } = await listPaymentLedger(c.get("db"), {
    amountMinor: q.amount,
    from: q.from ? new Date(q.from) : undefined,
    to: q.to ? new Date(q.to) : undefined,
    state: q.state,
    page: q.page,
    pageSize: q.pageSize,
  })
  const iso = (d: Date | null) => d?.toISOString() ?? null
  return c.json({
    items: rows.map((r) => ({
      paymentId: r.paymentId,
      orderId: r.orderId,
      orderNumber: r.orderNumber,
      orderStatus: r.orderStatus,
      paymentStatus: r.paymentStatus,
      amount: money(r.amountMinor, r.currency),
      recipient: r.recipient,
      email: r.email,
      phone: r.phone,
      orderCreatedAt: r.orderCreatedAt.toISOString(),
      proofStatus: r.proofStatus,
      proofUploadedAt: iso(r.proofUploadedAt),
      paidAtDeclared: iso(r.paidAtDeclared),
      declaredAmount:
        r.declaredAmountMinor !== null ? money(r.declaredAmountMinor, r.currency) : null,
      rejections: r.rejections,
      manualReference: r.manualReference,
      activityAt: r.activityAt.toISOString(),
    })),
    total,
    page: q.page,
    pageSize: q.pageSize,
  })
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
    actorId: c.get("adminUser").id,
  })
  audit(c, "order.ship", "order", order.id, undefined, body)
  c.executionCtx.waitUntil(
    c.get("notifier").email(
      {
        to: order.email,
        ...orderShippedEmail({
          orderNumber: order.orderNumber,
          carrier: body.carrier,
          trackingNumber: body.trackingNumber,
          trackingUrl: body.trackingUrl ?? null,
          orderUrl: `${config.STOREFRONT_URL}/order/${order.orderNumber}`,
        }),
      },
      { template: "order.shipped", orderId: order.id },
    ),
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

  const [inProducts, inCollections, settings] = await Promise.all([
    db
      .select({ productId: schema.productImages.productId })
      .from(schema.productImages)
      .where(eq(schema.productImages.r2Key, key)),
    db
      .select({ slug: schema.collections.slug })
      .from(schema.collections)
      .where(eq(schema.collections.heroR2Key, key)),
    getSiteSettings(db),
  ])
  const usage: string[] = []
  if (inProducts.length > 0) usage.push(`product images (${inProducts.length})`)
  for (const col of inCollections) usage.push(`collection "${col.slug}" hero`)
  if (settings?.ogImageR2Key === key) usage.push("default OG image")
  if (settings?.dbdBadgeR2Key === key) usage.push("DBD badge")
  return c.json({ key, usage })
})

adminRoutes.delete("/media/:id", async (c) => {
  const row = await deleteMedia(c.get("db"), c.req.param("id"))
  audit(c, "media.delete", "media", c.req.param("id"), row, undefined)
  return c.json({ ok: true })
})

// ── Refunds ─────────────────────────────────────────────────────────

adminRoutes.post("/orders/:id/refunds", zValidator("json", refundCreateSchema), async (c) => {
  const body = c.req.valid("json")
  const row = await recordRefund(c.get("db"), {
    orderId: c.req.param("id"),
    amountMinor: body.amountMinor,
    reason: body.reason,
    transferRef: body.transferRef,
    closeOrder: body.closeOrder,
    actorId: c.get("adminUser").id,
  })
  audit(c, "order.refund", "order", c.req.param("id"), undefined, row)
  return c.json(row, 201)
})

// ── Notifications ───────────────────────────────────────────────────

/**
 * Sends a logged message again, exactly as it was rendered the first time.
 * The new attempt gets its own row pointing back at this one.
 */
adminRoutes.post("/notifications/:id/resend", async (c) => {
  const row = await getNotification(c.get("db"), c.req.param("id"))
  if (!row) throw new AppError("NOT_FOUND", "Notification not found")
  const meta = { template: row.template, orderId: row.orderId, resendOf: row.id }
  if (row.channel === "email") {
    await c
      .get("notifier")
      .email({ to: row.recipient, subject: row.subject ?? "", text: row.body }, meta)
  } else {
    await c.get("notifier").lineAdmin(row.body, meta)
  }
  audit(c, "notification.resend", "notification", row.id)
  return c.json({ ok: true })
})

// ── Draft orders ────────────────────────────────────────────────────

/**
 * An order keyed in by staff for someone who bought over LINE or in person.
 * Reuses the checkout path — same quota claim, same payment intent, same pay
 * link — so nothing about a manual order is a special case downstream.
 */
adminRoutes.post("/orders", zValidator("json", adminCreateOrderSchema), async (c) => {
  const body = c.req.valid("json")
  const db = c.get("db")
  const config = c.get("config")

  const created = await createOrder(db, {
    items: body.items,
    email: body.email,
    phone: body.phone,
    lineId: body.lineId,
    shippingAddress: body.shippingAddress,
    heightCm: body.heightCm,
    weightKg: body.weightKg,
    note: body.note,
    discountCode: body.discountCode,
    // A LINE or in-person buyer gets a link and may not open it straight away.
    ttlMinutes: config.MANUAL_ORDER_TTL_HOURS * 60,
  })
  c.executionCtx.waitUntil(armWatermark(c.env.KV, created.expiresAt))

  const intent = await c.get("registry").get("promptpay").createPayment({
    orderNumber: created.orderNumber,
    amount: created.total,
  })
  await db.insert(schema.payments).values({
    orderId: created.orderId,
    provider: intent.provider,
    providerRef: intent.ref,
    method: intent.method,
    amountMinor: intent.amount.amountMinor,
    currency: intent.amount.currency,
    status: "pending",
  })
  if (body.adminNote) await setAdminNote(db, created.orderId, body.adminNote)

  if (body.markPaid) {
    await markOrderPaidManually(db, { orderId: created.orderId, actorId: c.get("adminUser").id })
  }

  audit(c, "order.create_manual", "order", created.orderId, undefined, {
    orderNumber: created.orderNumber,
    markPaid: body.markPaid,
  })
  return c.json(
    {
      id: created.orderId,
      orderNumber: created.orderNumber,
      payUrl: `${config.STOREFRONT_URL}/pay/${created.orderNumber}?t=${created.payToken}`,
      total: created.total,
    },
    201,
  )
})

// ── Inventory import ────────────────────────────────────────────────

/**
 * Rows by SKU. Quota is a cap, so it is set directly; stock is a count of
 * physical units, so it goes through the ledger as an adjustment — the
 * invariant that every stock change writes a movement holds for imports too.
 */
adminRoutes.post("/inventory/import", zValidator("json", inventoryImportSchema), async (c) => {
  const db = c.get("db")
  const { rows } = c.req.valid("json")
  const variants = await listAllVariants(db)
  const bySku = new Map(variants.map((v) => [v.variant.sku.toUpperCase(), v.variant]))
  const failed: { sku: string; error: string }[] = []
  let done = 0

  for (const row of rows) {
    const variant = bySku.get(row.sku.trim().toUpperCase())
    if (!variant) {
      failed.push({ sku: row.sku, error: "Unknown SKU" })
      continue
    }
    try {
      const patch: { id: string; quota?: number | null; priceMinor?: number | null } = {
        id: variant.id,
      }
      if (row.quota !== undefined) patch.quota = row.quota
      if (row.priceMinor !== undefined) patch.priceMinor = row.priceMinor
      if (patch.quota !== undefined || patch.priceMinor !== undefined) {
        await bulkUpdateVariants(db, [patch])
      }
      if (row.stock !== undefined && row.stock !== variant.stock) {
        await adjustInventory(db, {
          variantId: variant.id,
          mode: "stock",
          delta: row.stock - variant.stock,
          reason: row.stock > variant.stock ? "restock" : "adjust",
          note: "CSV import",
          actorId: c.get("adminUser").id,
        })
      }
      done++
    } catch (error) {
      failed.push({ sku: row.sku, error: error instanceof Error ? error.message : String(error) })
    }
  }
  audit(c, "inventory.import", "variant", undefined, undefined, { done, failed })
  return c.json({ done, failed })
})

// ── Staff (owner only) ──────────────────────────────────────────────

adminRoutes.get("/staff", requireOwner, async (c) =>
  c.json({
    items: (await listStaff(c.get("db"))).map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
    })),
  }),
)

adminRoutes.post("/staff", requireOwner, zValidator("json", staffCreateSchema), async (c) => {
  const row = await createStaff(c.get("db"), c.req.valid("json"))
  audit(c, "staff.create", "user", row.id, undefined, { email: row.email, role: row.role })
  return c.json(row, 201)
})

adminRoutes.patch(
  "/staff/:id/role",
  requireOwner,
  zValidator("json", staffRoleUpdateSchema),
  async (c) => {
    const id = c.req.param("id")
    if (id === c.get("adminUser").id) {
      throw new AppError("VALIDATION_ERROR", "Ask another owner to change your role")
    }
    const row = await setStaffRole(c.get("db"), id, c.req.valid("json").role)
    audit(c, "staff.role", "user", id, undefined, row)
    return c.json(row)
  },
)

adminRoutes.post(
  "/staff/:id/password",
  requireOwner,
  zValidator("json", staffPasswordSchema),
  async (c) => {
    const id = c.req.param("id")
    await setStaffPassword(c.get("db"), id, c.req.valid("json").password)
    audit(c, "staff.password", "user", id)
    return c.json({ ok: true })
  },
)

adminRoutes.post("/staff/:id/revoke-sessions", requireOwner, async (c) => {
  const id = c.req.param("id")
  const revoked = await revokeStaffSessions(c.get("db"), id)
  audit(c, "staff.revoke_sessions", "user", id, undefined, { revoked })
  return c.json({ ok: true, revoked })
})

adminRoutes.post("/staff/:id/reset-2fa", requireOwner, async (c) => {
  const id = c.req.param("id")
  await resetStaffTwoFactor(c.get("db"), id)
  audit(c, "staff.reset_2fa", "user", id)
  return c.json({ ok: true })
})

adminRoutes.delete("/staff/:id", requireOwner, async (c) => {
  const id = c.req.param("id")
  if (id === c.get("adminUser").id) {
    throw new AppError("VALIDATION_ERROR", "You cannot remove your own account")
  }
  await removeStaff(c.get("db"), id)
  audit(c, "staff.remove", "user", id)
  return c.json({ ok: true })
})

// ── Customers ───────────────────────────────────────────────────────

// Derived from orders — there is no customers table. See repo/customers.ts.
adminRoutes.get("/customers", zValidator("query", customerListQuerySchema), async (c) => {
  const q = c.req.valid("query")
  const { rows, total } = await listCustomers(c.get("db"), q)
  return c.json({
    items: rows.map((row) => ({
      email: row.email,
      name: row.name,
      phone: row.phone,
      orders: row.orders,
      spend: money(row.spendMinor, "THB"),
      firstOrderAt: row.firstOrderAt,
      lastOrderAt: row.lastOrderAt,
    })),
    total,
    page: q.page,
    pageSize: q.pageSize,
  })
})

adminRoutes.get("/customers/:email", async (c) => {
  const row = await getCustomer(c.get("db"), decodeURIComponent(c.req.param("email")))
  if (!row) throw new AppError("NOT_FOUND", "No orders from that address")
  return c.json({
    ...row,
    spend: money(row.spendMinor, "THB"),
    averageOrder: money(row.averageOrderMinor, "THB"),
    orders: row.orders.map((order) => ({
      ...order,
      total: money(order.totalMinor, order.currency),
    })),
  })
})

adminRoutes.get("/customers/export.csv", async (c) => {
  const { rows } = await listCustomers(c.get("db"), { page: 1, pageSize: 10_000 })
  const csv = toCsv(
    ["email", "name", "phone", "orders", "spend", "first_order", "last_order"],
    rows.map((r) => [
      r.email,
      r.name,
      r.phone,
      r.orders,
      (r.spendMinor / 100).toFixed(2),
      r.firstOrderAt,
      r.lastOrderAt,
    ]),
  )
  return csvResponse("customers.csv", csv)
})

// ── Discounts ───────────────────────────────────────────────────────

adminRoutes.get("/discounts", async (c) => {
  const db = c.get("db")
  const [rows, usage] = await Promise.all([listDiscounts(db), discountUsage(db)])
  const savedById = new Map(usage.map((u) => [u.discountId, u.totalMinor]))
  return c.json({
    items: rows.map((row) => ({
      ...row,
      startsAt: row.startsAt?.toISOString() ?? null,
      endsAt: row.endsAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      saved: money(savedById.get(row.id) ?? 0, "THB"),
    })),
  })
})

adminRoutes.post("/discounts", zValidator("json", discountUpsertSchema), async (c) => {
  const row = await upsertDiscount(c.get("db"), c.req.valid("json"))
  audit(c, "discount.create", "discount", row.id, undefined, row)
  return c.json(row, 201)
})

adminRoutes.patch("/discounts/:id", zValidator("json", discountUpsertSchema), async (c) => {
  const id = c.req.param("id")
  const row = await upsertDiscount(c.get("db"), c.req.valid("json"), id)
  audit(c, "discount.update", "discount", id, undefined, row)
  return c.json(row)
})

adminRoutes.delete("/discounts/:id", async (c) => {
  const row = await deleteDiscount(c.get("db"), c.req.param("id"))
  if (!row) throw new AppError("NOT_FOUND", "Discount not found")
  audit(c, "discount.delete", "discount", c.req.param("id"), row)
  return c.json({ ok: true })
})

// ── Subscribers / audit / exports ───────────────────────────────────

adminRoutes.get("/subscribers", zValidator("query", subscriberListQuerySchema), async (c) => {
  const q = c.req.valid("query")
  const [{ rows, total }, stats] = await Promise.all([
    listSubscribers(c.get("db"), q),
    subscriberStats(c.get("db"), 90),
  ])
  return c.json({ items: rows, total, stats, page: q.page, pageSize: q.pageSize })
})

adminRoutes.patch(
  "/subscribers/:id",
  zValidator("json", z.object({ status: z.enum(["subscribed", "unsubscribed"]) })),
  async (c) => {
    const row = await setSubscriberStatus(
      c.get("db"),
      c.req.param("id"),
      c.req.valid("json").status,
    )
    if (!row) throw new AppError("NOT_FOUND", "Subscriber not found")
    audit(c, "subscriber.status", "subscriber", row.id, undefined, { status: row.status })
    return c.json(row)
  },
)

adminRoutes.delete("/subscribers/:id", async (c) => {
  const row = await deleteSubscriber(c.get("db"), c.req.param("id"))
  if (!row) throw new AppError("NOT_FOUND", "Subscriber not found")
  audit(c, "subscriber.delete", "subscriber", c.req.param("id"), row)
  return c.json({ ok: true })
})

adminRoutes.get("/subscribers/export.csv", async (c) => {
  const rows = await allSubscriberRows(c.get("db"))
  const csv = toCsv(
    ["email", "status", "source", "created_at"],
    rows.map((r) => [r.email, r.status, r.source, r.createdAt.toISOString()]),
  )
  return csvResponse("subscribers.csv", csv)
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
