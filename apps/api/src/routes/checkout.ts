import {
  checkoutRequestSchema,
  discountQuoteRequestSchema,
  type MaskedAddressView,
  type OrderView,
  orderLookupQuerySchema,
  type PayAccess,
  type PaymentView,
  PROOF_MAX_BYTES,
  PROOF_MIME_TYPES,
  proofPresignRequestSchema,
  proofSubmitSchema,
  quoteRequestSchema,
  type ThaiAddress,
} from "@arthen/contracts"
import {
  AppError,
  buildPromptPayPayload,
  effectiveStatus,
  money,
  newOrderAdmin,
  proofSubmittedAdmin,
} from "@arthen/core"
import type { Db } from "@arthen/db"
import {
  createOrder,
  getLatestPayment,
  getLatestProof,
  getOrderByNumber,
  getOrderItems,
  getShipment,
  priceCart,
  schema,
  submitProof,
} from "@arthen/db"
import { zValidator } from "@hono/zod-validator"
import { eq } from "drizzle-orm"
import { Hono } from "hono"
import type { AppEnv } from "../app"
import type { Config } from "../env"
import { armWatermark } from "../expiry"
import { clientIp, rateLimit } from "../middleware/rate-limit"
import { proofKey } from "../r2"
import { verifyTurnstile } from "../turnstile"

export const checkoutRoutes = new Hono<AppEnv>()

type OrderRow = NonNullable<Awaited<ReturnType<typeof getOrderByNumber>>>

/**
 * Order numbers are sequential (spec format), so knowing one proves nothing.
 * Payment endpoints additionally require the order's pay token (handed out at
 * checkout and embedded in email links) or the email used at checkout.
 * Failures answer NOT_FOUND so enumeration reveals nothing.
 */
async function requirePayAccess(db: Db, orderNumber: string, access: PayAccess): Promise<OrderRow> {
  const order = await getOrderByNumber(db, orderNumber)
  if (order) {
    if (access.token && order.payToken && access.token === order.payToken) return order
    if (access.email && access.email.toLowerCase() === order.email.toLowerCase()) return order
  }
  throw new AppError("NOT_FOUND", "No order matches — check the link or your email")
}

/**
 * The public lookup never returns the full address: order numbers are
 * sequential, so a known email plus a guessed number must not yield a home
 * address and phone. Enough remains for the customer to confirm the
 * destination; the full address lives on admin views only.
 */
function maskAddress(address: ThaiAddress): MaskedAddressView {
  const digits = address.phone.replace(/\D/g, "")
  return {
    recipient: address.recipient,
    district: address.district,
    province: address.province,
    postalCode: address.postalCode,
    phoneMasked: `${digits.slice(0, 2)}x-xxx-${digits.slice(-4)}`,
  }
}

/** Assemble everything /pay/[orderNumber] needs, QR payload included. */
async function buildPaymentView(db: Db, config: Config, order: OrderRow): Promise<PaymentView> {
  const payment = await getLatestPayment(db, order.id)
  if (!payment) throw new AppError("INTERNAL", "Order has no payment record")
  const proof = await getLatestProof(db, payment.id)

  // The deadline applies the moment it passes, not when the cron next runs:
  // past it there is no QR to pay and no countdown to show.
  const status = effectiveStatus(order)
  const amount = money(payment.amountMinor, payment.currency)
  return {
    orderNumber: order.orderNumber,
    orderStatus: status,
    amount,
    method: payment.method,
    // Only while money is still owed. A slip under review needs no QR, and
    // showing one invites a second transfer.
    qrPayload:
      status === "pending_payment"
        ? buildPromptPayPayload({ promptpayId: config.promptpayId, amount })
        : null,
    promptpayAccountName: config.promptpayAccountName,
    // A slip under review has no timer, so only an unpaid order counts down.
    expiresAt: status === "pending_payment" ? (order.expiresAt?.toISOString() ?? null) : null,
    proof: proof
      ? {
          status: proof.status,
          rejectReason: proof.rejectReason,
          uploadedAt: proof.uploadedAt.toISOString(),
        }
      : null,
  }
}

checkoutRoutes.post(
  "/checkout/quote",
  rateLimit((c) => c.env.KV, { scope: "quote", limit: 60, windowSeconds: 600 }),
  zValidator("json", quoteRequestSchema),
  async (c) => {
    const { lines, totals } = await priceCart(c.get("db"), c.req.valid("json").items, new Date())
    return c.json({
      lines: lines.map((line) => ({
        variantId: line.variant.id,
        productName: line.variant.productName,
        size: line.variant.size,
        color: line.variant.color,
        unitPrice: line.unitPrice,
        qty: line.qty,
        lineTotal: line.lineTotal,
        available: true,
      })),
      subtotal: totals.subtotal,
      shipping: totals.shipping,
      discount: totals.discount,
      total: totals.total,
    })
  },
)

/**
 * Prices a promo code against a cart, before the shopper commits to anything.
 *
 * Rate limited per IP: without it this endpoint answers "does this code exist?"
 * as fast as anyone can ask, which is a code-guessing oracle.
 */
checkoutRoutes.post(
  "/checkout/discount",
  rateLimit((c) => c.env.KV, { scope: "discount", limit: 20, windowSeconds: 600 }),
  zValidator("json", discountQuoteRequestSchema),
  async (c) => {
    const body = c.req.valid("json")
    const { totals, discount } = await priceCart(c.get("db"), body.items, new Date(), body.code)
    if (!discount) throw new AppError("VALIDATION_ERROR", "That code is not valid")
    return c.json({
      code: discount.code,
      discount: money(discount.amountMinor, totals.total.currency),
      subtotal: totals.subtotal,
      shipping: totals.shipping,
      total: totals.total,
      freeShipping: discount.freeShipping,
    })
  },
)

checkoutRoutes.post(
  "/checkout",
  rateLimit((c) => c.env.KV, { scope: "checkout", limit: 5, windowSeconds: 600 }),
  zValidator("json", checkoutRequestSchema),
  async (c) => {
    const body = c.req.valid("json")
    const db = c.get("db")
    const config = c.get("config")

    // Anti-bot gate (optional, on when TURNSTILE_SECRET_KEY is configured).
    await verifyTurnstile(config, body.turnstileToken, clientIp(c))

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
      ttlMinutes: config.RESERVATION_TTL_MINUTES,
    })

    // Tell the expiry cron a hold now exists, so it wakes Postgres when this
    // one falls due instead of every five minutes regardless (see expiry.ts).
    c.executionCtx.waitUntil(armWatermark(c.env.KV, created.expiresAt))

    // Reservation committed — create the payment intent via the registry seam.
    const provider = c.get("registry").get("promptpay")
    const intent = await provider.createPayment({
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

    const items = await getOrderItems(db, created.orderId)
    const itemSummary = items.map((i) => `${i.sizeSnapshot} ×${i.qty}`).join(", ")
    c.executionCtx.waitUntil(
      c.get("notifier").lineAdmin(
        newOrderAdmin({
          orderNumber: created.orderNumber,
          total: created.total,
          itemSummary,
          email: body.email,
        }),
        { template: "admin.new_order", orderId: created.orderId },
      ),
    )

    const orderRow = await getOrderByNumber(db, created.orderNumber)
    if (!orderRow) throw new AppError("INTERNAL", "Order vanished after creation")
    const payment = await buildPaymentView(db, config, orderRow)
    // payToken is delivered exactly once, here — never on the public GET.
    return c.json({ orderNumber: created.orderNumber, payToken: created.payToken, payment }, 201)
  },
)

checkoutRoutes.get(
  "/checkout/:number/payment",
  // Fetched server-side by the storefront, so every customer shares one IP —
  // count per order instead: that is what token/email guessing probes.
  rateLimit((c) => c.env.KV, {
    scope: "payment",
    limit: 60,
    windowSeconds: 600,
    key: (c) => c.req.param("number"),
  }),
  async (c) => {
    const order = await requirePayAccess(c.get("db"), c.req.param("number"), {
      token: c.req.query("token") || undefined,
      email: c.req.query("email") || undefined,
    })
    return c.json(await buildPaymentView(c.get("db"), c.get("config"), order))
  },
)

checkoutRoutes.post(
  "/checkout/:number/proof/presign",
  rateLimit((c) => c.env.KV, { scope: "proof", limit: 10, windowSeconds: 600 }),
  zValidator("json", proofPresignRequestSchema),
  async (c) => {
    const body = c.req.valid("json")
    const orderNumber = c.req.param("number")
    const order = await requirePayAccess(c.get("db"), orderNumber, body)
    const status = effectiveStatus(order)
    if (status === "expired" || status === "cancelled") {
      throw new AppError("ORDER_EXPIRED", "This order has expired")
    }
    if (status !== "pending_payment" && status !== "payment_submitted") {
      throw new AppError("VALIDATION_ERROR", "Payment for this order is already settled")
    }
    const key = proofKey(orderNumber, body.filename)
    const uploadUrl = await c.get("storage").presignPut(key, body.mime, 900)
    return c.json({ uploadUrl, key, expiresInSeconds: 900 })
  },
)

checkoutRoutes.post(
  "/checkout/:number/proof",
  // Separate scope from the presign limiter so the two steps don't halve each other.
  rateLimit((c) => c.env.KV, { scope: "proof-submit", limit: 10, windowSeconds: 600 }),
  zValidator("json", proofSubmitSchema),
  async (c) => {
    const body = c.req.valid("json")
    const db = c.get("db")
    const orderNumber = c.req.param("number")
    await requirePayAccess(db, orderNumber, body)
    // A proof may only reference this order's own upload prefix — presign
    // generates keys under it, so anything else is someone else's object.
    if (!body.key.startsWith(`proofs/${orderNumber}/`)) {
      throw new AppError("VALIDATION_ERROR", "Proof key does not belong to this order")
    }
    // The presigned PUT cannot bind size or type (browsers can't set
    // Content-Length; HEIC file.type is unreliable), so verify the uploaded
    // object here. Public-bucket fallback covers pre-split uploads.
    const head = (await c.env.R2_PRIVATE.head(body.key)) ?? (await c.env.R2.head(body.key))
    if (!head) {
      throw new AppError("VALIDATION_ERROR", "Upload not found — try uploading the slip again")
    }
    const contentType = head.httpMetadata?.contentType ?? ""
    if (
      head.size > PROOF_MAX_BYTES ||
      !(PROOF_MIME_TYPES as readonly string[]).includes(contentType)
    ) {
      c.executionCtx.waitUntil(c.env.R2_PRIVATE.delete(body.key))
      throw new AppError("VALIDATION_ERROR", "Slip must be an image or PDF under 10 MB")
    }
    const { order } = await submitProof(db, {
      orderNumber,
      r2Key: body.key,
      declaredAmountMinor: body.declaredAmountMinor,
      paidAtDeclared: body.paidAtDeclared ? new Date(body.paidAtDeclared) : undefined,
    })
    c.executionCtx.waitUntil(
      c.get("notifier").lineAdmin(
        proofSubmittedAdmin({
          orderNumber: order.orderNumber,
          declaredAmount:
            body.declaredAmountMinor !== undefined
              ? money(body.declaredAmountMinor, order.currency)
              : null,
        }),
        { template: "admin.proof_submitted", orderId: order.id },
      ),
    )
    const updated = await getOrderByNumber(db, order.orderNumber)
    if (!updated) throw new AppError("INTERNAL", "Order vanished after proof submit")
    return c.json(await buildPaymentView(db, c.get("config"), updated), 201)
  },
)

checkoutRoutes.get(
  "/orders/lookup",
  // Order numbers are sequential, so the attack is one known email walked
  // across the day's numbers — count per email. Per IP would not work here:
  // the storefront fetches this server-side, and every customer's lookup
  // would share the Worker's egress address.
  rateLimit((c) => c.env.KV, {
    scope: "lookup",
    limit: 20,
    windowSeconds: 600,
    key: (c) => c.req.query("email")?.trim().toLowerCase() || undefined,
  }),
  zValidator("query", orderLookupQuerySchema),
  async (c) => {
    const { number, email } = c.req.valid("query")
    const db = c.get("db")
    const order = await getOrderByNumber(db, number)
    if (!order || order.email.toLowerCase() !== email.toLowerCase()) {
      throw new AppError("NOT_FOUND", "No order matches that number and email")
    }
    const [items, shipment, shipDateRows] = await Promise.all([
      getOrderItems(db, order.id),
      getShipment(db, order.id),
      // Estimated ship date of the ordered product(s) — latest wins.
      db
        .select({ estimatedShipDate: schema.products.estimatedShipDate })
        .from(schema.orderItems)
        .innerJoin(schema.variants, eq(schema.variants.id, schema.orderItems.variantId))
        .innerJoin(schema.products, eq(schema.products.id, schema.variants.productId))
        .where(eq(schema.orderItems.orderId, order.id)),
    ])
    const estimatedShipDate =
      shipDateRows
        .map((r) => r.estimatedShipDate)
        .filter((d): d is string => d !== null)
        .sort()
        .at(-1) ?? null

    const status = effectiveStatus(order)
    const view: OrderView = {
      orderNumber: order.orderNumber,
      status,
      sellingMode: order.sellingMode,
      createdAt: order.createdAt.toISOString(),
      confirmedAt: order.confirmedAt?.toISOString() ?? null,
      shippedAt: order.shippedAt?.toISOString() ?? null,
      expiresAt: status === "pending_payment" ? (order.expiresAt?.toISOString() ?? null) : null,
      history: order.statusHistory,
      estimatedShipDate: order.sellingMode === "preorder" ? estimatedShipDate : null,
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
      shippingAddress: maskAddress(order.shippingAddress),
      tracking: shipment
        ? {
            carrier: shipment.carrier,
            trackingNumber: shipment.trackingNumber,
            trackingUrl: shipment.trackingUrl,
            shippedAt: shipment.shippedAt?.toISOString() ?? null,
          }
        : null,
    }
    return c.json(view)
  },
)

/** 501 until a provider that implements verifyWebhook registers (e.g. Omise). */
checkoutRoutes.post("/webhooks/:provider", async (c) => {
  const provider = c.get("registry").find(c.req.param("provider"))
  if (!provider?.verifyWebhook) {
    return c.json(
      { error: { code: "INTERNAL", message: "No webhook-capable provider registered here yet" } },
      501,
    )
  }
  const raw = await c.req.text()
  const event = await provider.verifyWebhook(raw, Object.fromEntries(c.req.raw.headers))
  if (!event) throw new AppError("UNAUTHORIZED", "Webhook signature verification failed")

  const db = c.get("db")
  // Idempotency ledger: a replayed event id is acknowledged and ignored.
  const inserted = await db
    .insert(schema.processedEvents)
    .values({ eventId: event.eventId, provider: provider.name, payload: { raw, event } })
    .onConflictDoNothing({ target: schema.processedEvents.eventId })
    .returning({ eventId: schema.processedEvents.eventId })
  if (inserted.length === 0) return c.json({ ok: true, duplicate: true })

  // Future providers map their event → payment/order updates here.
  return c.json({ ok: true })
})
