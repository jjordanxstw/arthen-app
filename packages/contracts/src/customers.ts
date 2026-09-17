import { z } from "zod"
import { thaiAddressSchema } from "./address"
import { moneySchema, uuidSchema } from "./common"
import { orderStatusSchema } from "./orders"
import { subscriberStatusSchema } from "./subscribers"

/**
 * Customers, as seen by admin.
 *
 * Assembled from orders rather than stored: checkout is guest-only and the
 * email is already the identity everywhere else, so a table would mean keeping
 * two records of one person in step for no new capability.
 */
export const customerListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  q: z.string().max(254).optional(),
  repeatOnly: z.coerce.boolean().default(false),
  sort: z.enum(["recent", "spend", "orders"]).default("recent"),
})
export type CustomerListQuery = z.infer<typeof customerListQuerySchema>

export const customerRowSchema = z.object({
  email: z.string(),
  name: z.string().nullable(),
  phone: z.string().nullable(),
  orders: z.number().int(),
  spend: moneySchema,
  firstOrderAt: z.string(),
  lastOrderAt: z.string(),
})
export type CustomerRowView = z.infer<typeof customerRowSchema>

export const customerDetailSchema = z.object({
  email: z.string(),
  name: z.string().nullable(),
  phone: z.string().nullable(),
  lineId: z.string().nullable(),
  address: thaiAddressSchema.nullable(),
  /** Null when this person never signed up to the list. */
  subscriberStatus: subscriberStatusSchema.nullable(),
  orderCount: z.number().int(),
  paidOrderCount: z.number().int(),
  spend: moneySchema,
  averageOrder: moneySchema,
  firstOrderAt: z.string().nullable(),
  lastOrderAt: z.string().nullable(),
  /** What they actually keep buying — the answer to "which size am I?". */
  sizes: z.array(z.object({ size: z.string(), qty: z.number().int() })),
  orders: z.array(
    z.object({
      id: uuidSchema,
      orderNumber: z.string(),
      status: orderStatusSchema,
      total: moneySchema,
      createdAt: z.string(),
      items: z.array(
        z.object({
          sku: z.string(),
          productName: z.string(),
          size: z.string(),
          qty: z.number().int(),
        }),
      ),
    }),
  ),
})
export type CustomerDetail = z.infer<typeof customerDetailSchema>
