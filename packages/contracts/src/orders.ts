import { ORDER_STATUSES } from "@arthen/core"
import { z } from "zod"
import { moneySchema } from "./common"

export const orderStatusSchema = z.enum(ORDER_STATUSES)
export type OrderStatusDto = z.infer<typeof orderStatusSchema>

export const orderLookupQuerySchema = z.object({
  number: z.string().regex(/^PO-\d{6}-\d{4,}$/, "order number looks like PO-YYMMDD-XXXX"),
  email: z.email(),
})
export type OrderLookupQuery = z.infer<typeof orderLookupQuerySchema>

export const orderItemViewSchema = z.object({
  sku: z.string(),
  productName: z.string(),
  size: z.string(),
  color: z.string().nullable(),
  imageKey: z.string().nullable(),
  unitPrice: moneySchema,
  qty: z.number().int(),
})
export type OrderItemView = z.infer<typeof orderItemViewSchema>

export const trackingViewSchema = z.object({
  carrier: z.string(),
  trackingNumber: z.string(),
  trackingUrl: z.url().nullable(),
  shippedAt: z.iso.datetime({ offset: true }).nullable(),
})

/**
 * Privacy-reduced address for the public lookup. Order numbers are sequential,
 * so number+email is guessable for a known email — the lookup shows enough for
 * the customer to confirm the destination, never the full street address.
 * The full address stays on admin views and the checkout confirmation.
 */
export const maskedAddressViewSchema = z.object({
  recipient: z.string(),
  district: z.string(),
  province: z.string(),
  postalCode: z.string(),
  /** e.g. "08x-xxx-5678" — only the leading 2 and trailing 4 digits survive. */
  phoneMasked: z.string(),
})
export type MaskedAddressView = z.infer<typeof maskedAddressViewSchema>

/** Customer-facing order view returned by /v1/orders/lookup. */
/** One move of the order: the status it was moved to, and when. */
export const statusStampSchema = z.object({
  status: orderStatusSchema,
  at: z.iso.datetime({ offset: true }),
})
export type StatusStamp = z.infer<typeof statusStampSchema>

export const orderViewSchema = z.object({
  orderNumber: z.string(),
  status: orderStatusSchema,
  sellingMode: z.enum(["preorder", "stocked"]),
  createdAt: z.iso.datetime({ offset: true }),
  confirmedAt: z.iso.datetime({ offset: true }).nullable(),
  shippedAt: z.iso.datetime({ offset: true }).nullable(),
  expiresAt: z.iso.datetime({ offset: true }).nullable(),
  /** Every stage reached so far, oldest first — what the tracking page dates. */
  history: z.array(statusStampSchema),
  estimatedShipDate: z.iso.date().nullable(),
  items: z.array(orderItemViewSchema),
  subtotal: moneySchema,
  shipping: moneySchema,
  discount: moneySchema,
  total: moneySchema,
  shippingAddress: maskedAddressViewSchema,
  tracking: trackingViewSchema.nullable(),
})
export type OrderView = z.infer<typeof orderViewSchema>
