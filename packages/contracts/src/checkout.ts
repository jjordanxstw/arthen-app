import { z } from "zod"
import { thaiAddressSchema } from "./address"
import { emptyToUndefined, moneySchema, thaiPhoneSchema, uuidSchema } from "./common"
import { discountCodeSchema } from "./discounts"
import { orderStatusSchema } from "./orders"

export const checkoutItemSchema = z.object({
  variantId: uuidSchema,
  qty: z.number().int().min(1).max(10),
})

export const quoteRequestSchema = z.object({
  items: z.array(checkoutItemSchema).min(1).max(20),
})
export type QuoteRequest = z.infer<typeof quoteRequestSchema>

export const quoteLineSchema = z.object({
  variantId: uuidSchema,
  productName: z.string(),
  size: z.string(),
  color: z.string().nullable(),
  unitPrice: moneySchema,
  qty: z.number().int(),
  lineTotal: moneySchema,
  available: z.boolean(),
})

export const quoteResponseSchema = z.object({
  lines: z.array(quoteLineSchema),
  subtotal: moneySchema,
  shipping: moneySchema,
  discount: moneySchema,
  total: moneySchema,
})
export type QuoteResponse = z.infer<typeof quoteResponseSchema>

/** Hard cap on units per order — limits inventory-hold abuse (spammed unpaid
 *  orders can tie up at most this much quota per attempt). */
export const MAX_UNITS_PER_ORDER = 10

/**
 * The fields, before the units cap. Exported so the admin's manual-order
 * shape can `.omit()` the bot token — Zod 4 refuses to omit from a refined
 * object, so the refinement is applied one step later, to both.
 */
export const checkoutFieldsSchema = z.object({
  items: z.array(checkoutItemSchema).min(1).max(20),
  email: z.email().max(254),
  phone: thaiPhoneSchema,
  lineId: emptyToUndefined(z.string().max(100).optional()),
  shippingAddress: thaiAddressSchema,
  /** Optional fit info — helps size recommendations, never required. */
  heightCm: z.number().int().min(80).max(250).optional(),
  weightKg: z.number().int().min(25).max(250).optional(),
  note: emptyToUndefined(z.string().max(500).optional()),
  /** Cloudflare Turnstile response — required when the shop enables it. */
  /** Promo code as typed. Re-validated server-side inside the transaction. */
  discountCode: emptyToUndefined(discountCodeSchema.optional()),
  turnstileToken: emptyToUndefined(z.string().max(4000).optional()),
})

export const checkoutRequestSchema = checkoutFieldsSchema.refine(
  (value) => value.items.reduce((acc, item) => acc + item.qty, 0) <= MAX_UNITS_PER_ORDER,
  { message: `At most ${MAX_UNITS_PER_ORDER} units per order`, path: ["items"] },
)
export type CheckoutRequest = z.infer<typeof checkoutRequestSchema>

/** Everything /pay/[orderNumber] needs. No PII beyond the order number. */
export const paymentViewSchema = z.object({
  orderNumber: z.string(),
  orderStatus: orderStatusSchema,
  amount: moneySchema,
  method: z.string(),
  qrPayload: z.string().nullable(),
  promptpayAccountName: z.string().nullable(),
  expiresAt: z.iso.datetime({ offset: true }).nullable(),
  proof: z
    .object({
      status: z.enum(["pending", "approved", "rejected"]),
      rejectReason: z.string().nullable(),
      uploadedAt: z.iso.datetime({ offset: true }),
    })
    .nullable(),
})
export type PaymentView = z.infer<typeof paymentViewSchema>

export const checkoutResponseSchema = z.object({
  orderNumber: z.string(),
  /**
   * One-time capability token for the pay page. Order numbers are sequential
   * by spec, so payment endpoints require this token (or the order email) —
   * guessing a number alone reveals and permits nothing.
   */
  payToken: z.string(),
  payment: paymentViewSchema,
})
export type CheckoutResponse = z.infer<typeof checkoutResponseSchema>

/** Proves the caller owns the order: the pay token from checkout/email link,
 *  or the email used at checkout. */
export const payAccessSchema = z.object({
  token: emptyToUndefined(z.string().max(100).optional()),
  email: emptyToUndefined(z.email().optional()),
})
export type PayAccess = z.infer<typeof payAccessSchema>

/** Accepted slip types + size cap — also enforced server-side after upload. */
export const PROOF_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
] as const
export const PROOF_MAX_BYTES = 10 * 1024 * 1024

export const proofPresignRequestSchema = payAccessSchema.extend({
  filename: z.string().min(1).max(200),
  mime: z.enum(PROOF_MIME_TYPES),
  sizeBytes: z.number().int().positive().max(PROOF_MAX_BYTES),
})
export type ProofPresignRequest = z.infer<typeof proofPresignRequestSchema>

export const presignResponseSchema = z.object({
  uploadUrl: z.url(),
  key: z.string(),
  expiresInSeconds: z.number().int(),
})
export type PresignResponse = z.infer<typeof presignResponseSchema>

export const proofSubmitSchema = payAccessSchema.extend({
  key: z.string().min(1),
  declaredAmountMinor: z.number().int().positive().optional(),
  paidAtDeclared: z.iso.datetime({ offset: true }).optional(),
})
export type ProofSubmit = z.infer<typeof proofSubmitSchema>
