import { z } from "zod"
import { thaiAddressSchema } from "./address"
import { emptyToUndefined, moneySchema, thaiPhoneSchema, uuidSchema } from "./common"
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

export const checkoutRequestSchema = z.object({
  items: z.array(checkoutItemSchema).min(1).max(20),
  email: z.email().max(254),
  phone: thaiPhoneSchema,
  lineId: emptyToUndefined(z.string().max(100).optional()),
  shippingAddress: thaiAddressSchema,
  /** Optional fit info — helps size recommendations, never required. */
  heightCm: z.number().int().min(80).max(250).optional(),
  weightKg: z.number().int().min(25).max(250).optional(),
  note: emptyToUndefined(z.string().max(500).optional()),
})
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
  payment: paymentViewSchema,
})
export type CheckoutResponse = z.infer<typeof checkoutResponseSchema>

export const proofPresignRequestSchema = z.object({
  filename: z.string().min(1).max(200),
  mime: z.enum(["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"]),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(10 * 1024 * 1024),
})
export type ProofPresignRequest = z.infer<typeof proofPresignRequestSchema>

export const presignResponseSchema = z.object({
  uploadUrl: z.url(),
  key: z.string(),
  expiresInSeconds: z.number().int(),
})
export type PresignResponse = z.infer<typeof presignResponseSchema>

export const proofSubmitSchema = z.object({
  key: z.string().min(1),
  declaredAmountMinor: z.number().int().positive().optional(),
  paidAtDeclared: z.iso.datetime({ offset: true }).optional(),
})
export type ProofSubmit = z.infer<typeof proofSubmitSchema>
