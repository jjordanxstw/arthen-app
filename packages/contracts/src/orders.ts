import { ORDER_STATUSES } from "@arthen/core"
import { z } from "zod"
import { thaiAddressSchema } from "./address"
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

/** Customer-facing order view returned by /v1/orders/lookup. */
export const orderViewSchema = z.object({
  orderNumber: z.string(),
  status: orderStatusSchema,
  sellingMode: z.enum(["preorder", "stocked"]),
  createdAt: z.iso.datetime({ offset: true }),
  confirmedAt: z.iso.datetime({ offset: true }).nullable(),
  shippedAt: z.iso.datetime({ offset: true }).nullable(),
  expiresAt: z.iso.datetime({ offset: true }).nullable(),
  estimatedShipDate: z.iso.date().nullable(),
  items: z.array(orderItemViewSchema),
  subtotal: moneySchema,
  shipping: moneySchema,
  discount: moneySchema,
  total: moneySchema,
  shippingAddress: thaiAddressSchema,
  tracking: trackingViewSchema.nullable(),
})
export type OrderView = z.infer<typeof orderViewSchema>
