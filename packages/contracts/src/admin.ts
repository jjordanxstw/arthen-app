import { z } from "zod"
import { thaiAddressSchema } from "./address"
import { productStatusSchema, sellingModeSchema, sizeChartSchema } from "./catalog"
import { emptyToUndefined, moneySchema, slugSchema, uuidSchema } from "./common"
import { coverSchema, listingViewSchema, socialLinksSchema } from "./content"
import { notificationViewSchema, refundViewSchema, shippingProfileSchema } from "./ops"
import { orderItemViewSchema, orderStatusSchema } from "./orders"

// ── Auth ────────────────────────────────────────────────────────────

export const adminRoleSchema = z.enum(["owner", "admin"])
export type AdminRole = z.infer<typeof adminRoleSchema>

// ── Products & variants ─────────────────────────────────────────────

const nullableText = (max: number) =>
  emptyToUndefined(z.string().max(max).optional()).nullable().default(null)

export const productUpsertSchema = z.object({
  slug: slugSchema,
  name: z.string().min(1).max(160),
  subtitle: nullableText(240),
  description: z.string().min(1).max(8000),
  story: nullableText(8000),
  material: nullableText(2000),
  careInstructions: nullableText(2000),
  sellingMode: sellingModeSchema,
  status: productStatusSchema,
  currency: z.string().length(3).default("THB"),
  priceMinor: z.number().int().positive(),
  compareAtMinor: z.number().int().positive().nullable().default(null),
  shippingMinor: z.number().int().min(0).default(5000),
  sizeChart: sizeChartSchema.nullable().default(null),
  preorderOpensAt: z.iso.datetime({ offset: true }).nullable().default(null),
  preorderClosesAt: z.iso.datetime({ offset: true }).nullable().default(null),
  /** Go-live moment for an active product; null publishes at once. */
  publishAt: z.iso.datetime({ offset: true }).nullable().default(null),
  estimatedShipDate: z.iso.date().nullable().default(null),
  minQuantity: z.number().int().positive().nullable().default(null),
  sortOrder: z.number().int().default(0),
  isFeatured: z.boolean().default(false),
  seoTitle: nullableText(160),
  seoDescription: nullableText(300),
})
export type ProductUpsert = z.infer<typeof productUpsertSchema>

export const variantUpsertSchema = z.object({
  sku: z.string().min(1).max(60),
  size: z.string().min(1).max(10),
  color: emptyToUndefined(z.string().max(40).optional()).nullable().default(null),
  priceMinor: z.number().int().positive().nullable().default(null), // null = inherit product price
  quota: z.number().int().min(0).nullable().default(null),
  stock: z.number().int().min(0).default(0),
  weightGrams: z.number().int().positive().default(400),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
})
export type VariantUpsert = z.infer<typeof variantUpsertSchema>

export const bulkVariantUpdateSchema = z.object({
  updates: z
    .array(
      z.object({
        id: uuidSchema,
        quota: z.number().int().min(0).nullable().optional(),
        stock: z.number().int().min(0).optional(),
        priceMinor: z.number().int().positive().nullable().optional(),
        isActive: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(100),
})

export const productImageUpsertSchema = z.object({
  key: z.string().min(1),
  alt: z.string().min(1).max(300),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  variantColor: emptyToUndefined(z.string().max(40).optional()).nullable().default(null),
})

export const productImagesReplaceSchema = z.object({
  images: z.array(productImageUpsertSchema).max(20),
})

export const reorderSchema = z.object({
  ids: z.array(uuidSchema).min(1).max(200),
})

// ── Collections ─────────────────────────────────────────────────────

export const collectionUpsertSchema = z.object({
  slug: slugSchema,
  name: z.string().min(1).max(160),
  description: nullableText(4000),
  heroKey: emptyToUndefined(z.string().optional()).nullable().default(null),
  releasedAt: emptyToUndefined(z.iso.date().optional()).nullable().default(null),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
  seoTitle: nullableText(160),
  seoDescription: nullableText(300),
})

export const collectionProductsSchema = z.object({
  productIds: z.array(uuidSchema).max(200), // in display order
})

// ── Content ─────────────────────────────────────────────────────────

export const pageUpsertSchema = z.object({
  slug: slugSchema,
  title: z.string().min(1).max(160),
  body: z.string().min(1).max(60000), // markdown
  isPublished: z.boolean().default(true),
  publishAt: z.iso.datetime({ offset: true }).nullable().default(null),
  seoTitle: nullableText(160),
  seoDescription: nullableText(300),
})

export const faqUpsertSchema = z.object({
  question: z.string().min(1).max(300),
  answer: z.string().min(1).max(4000),
  position: z.number().int().default(0),
  isActive: z.boolean().default(true),
})

export const reviewUpsertSchema = z.object({
  authorName: z.string().min(1).max(120),
  rating: z.number().int().min(1).max(5),
  title: nullableText(160),
  body: z.string().min(1).max(4000),
  productId: uuidSchema.nullable().default(null),
  isFeatured: z.boolean().default(false),
  isPublished: z.boolean().default(true),
  reviewedAt: z.iso.datetime({ offset: true }),
})

export const siteSettingsUpdateSchema = z.object({
  announcementItems: z.array(z.string().min(1).max(160)).max(10).optional(),
  announcementActive: z.boolean().optional(),
  brandName: z.string().min(1).max(80).optional(),
  tagline: nullableText(160).optional(),
  contactEmail: emptyToUndefined(z.email().optional()).nullable().optional(),
  contactPhone: nullableText(40).optional(),
  contactAddress: nullableText(500).optional(),
  socialLinks: socialLinksSchema.optional(),
  defaultSeoTitle: nullableText(160).optional(),
  defaultSeoDescription: nullableText(300).optional(),
  ogImageKey: emptyToUndefined(z.string().optional()).nullable().optional(),
  shippingNote: nullableText(1000).optional(),
  dbdBadgeKey: emptyToUndefined(z.string().optional()).nullable().optional(),
  dbdBadgeUrl: emptyToUndefined(z.url().optional()).nullable().optional(),
  listingViews: z.array(listingViewSchema).min(1).max(6).optional(),
  cover: coverSchema.optional(),
  shipping: shippingProfileSchema.optional(),
})
export type SiteSettingsUpdate = z.infer<typeof siteSettingsUpdateSchema>

// ── Orders ──────────────────────────────────────────────────────────

export const adminOrderListQuerySchema = z.object({
  status: orderStatusSchema.optional(),
  q: z.string().max(120).optional(), // order number, email, phone
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
})
export type AdminOrderListQuery = z.infer<typeof adminOrderListQuerySchema>

export const adminOrderRowSchema = z.object({
  id: uuidSchema,
  orderNumber: z.string(),
  status: orderStatusSchema,
  email: z.string(),
  total: moneySchema,
  itemCount: z.number().int(),
  proofStatus: z.enum(["pending", "approved", "rejected"]).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  expiresAt: z.iso.datetime({ offset: true }).nullable(),
})
export type AdminOrderRow = z.infer<typeof adminOrderRowSchema>

export const orderEventSchema = z.object({
  at: z.iso.datetime({ offset: true }),
  label: z.string(),
  actor: z.string().nullable(),
})

export const adminOrderDetailSchema = z.object({
  id: uuidSchema,
  orderNumber: z.string(),
  status: orderStatusSchema,
  sellingMode: sellingModeSchema,
  email: z.string(),
  phone: z.string(),
  lineId: z.string().nullable(),
  items: z.array(orderItemViewSchema),
  subtotal: moneySchema,
  shipping: moneySchema,
  discount: moneySchema,
  total: moneySchema,
  shippingAddress: thaiAddressSchema,
  customerHeightCm: z.number().nullable(),
  customerWeightKg: z.number().nullable(),
  note: z.string().nullable(),
  adminNote: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  expiresAt: z.iso.datetime({ offset: true }).nullable(),
  confirmedAt: z.iso.datetime({ offset: true }).nullable(),
  shippedAt: z.iso.datetime({ offset: true }).nullable(),
  cancelledAt: z.iso.datetime({ offset: true }).nullable(),
  nextStatuses: z.array(orderStatusSchema),
  payment: z
    .object({
      id: uuidSchema,
      provider: z.string(),
      method: z.string(),
      amount: moneySchema,
      status: z.enum(["pending", "submitted", "succeeded", "failed", "expired", "refunded"]),
      /** Bank reference typed when confirmed without a reviewed slip. */
      manualReference: z.string().nullable(),
    })
    .nullable(),
  /** Slips already rejected on this order; at PROOF_REJECTION_LIMIT - 1 the
   *  next rejection cancels it. */
  proofRejections: z.number().int(),
  proof: z
    .object({
      id: uuidSchema,
      status: z.enum(["pending", "approved", "rejected"]),
      declaredAmount: moneySchema.nullable(),
      paidAtDeclared: z.iso.datetime({ offset: true }).nullable(),
      uploadedAt: z.iso.datetime({ offset: true }),
      rejectReason: z.string().nullable(),
    })
    .nullable(),
  shipment: z
    .object({
      carrier: z.string(),
      trackingNumber: z.string(),
      trackingUrl: z.url().nullable(),
      status: z.enum(["pending", "in_transit", "delivered", "failed"]),
    })
    .nullable(),
  history: z.array(orderEventSchema),
  refunds: z.array(refundViewSchema),
  /** Everything refunded so far, so a partial refund form knows its ceiling. */
  refundedTotal: moneySchema,
  notifications: z.array(notificationViewSchema),
})
export type AdminOrderDetail = z.infer<typeof adminOrderDetailSchema>

export const orderTransitionSchema = z.object({
  to: orderStatusSchema,
})

export const rejectProofSchema = z.object({
  reason: z.string().min(3).max(500),
})

/**
 * Confirming money without a reviewed slip (Mark as paid, Confirm late
 * payment) requires what the bank showed, so every such confirmation can be
 * traced back to a line on the statement.
 */
export const manualPaymentSchema = z.object({
  reference: z.string().trim().min(3).max(200),
})

/** "890", "890.5", "1,290.00" → satang. */
const thbAmountSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/,/g, ""))
  .pipe(z.string().regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter an amount like 890 or 890.50"))
  .transform((v) => Math.round(Number(v) * 100))

export const paymentLedgerStateSchema = z.enum([
  "review",
  "waiting",
  "paid",
  "expired",
  "cancelled",
])

export const paymentLedgerQuerySchema = z.object({
  amount: emptyToUndefined(thbAmountSchema.optional()),
  from: emptyToUndefined(z.iso.datetime({ offset: true }).optional()),
  to: emptyToUndefined(z.iso.datetime({ offset: true }).optional()),
  state: emptyToUndefined(paymentLedgerStateSchema.optional()),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
})
export type PaymentLedgerQuery = z.input<typeof paymentLedgerQuerySchema>

export const paymentLedgerRowSchema = z.object({
  paymentId: uuidSchema,
  orderId: uuidSchema,
  orderNumber: z.string(),
  orderStatus: orderStatusSchema,
  paymentStatus: z.string(),
  amount: moneySchema,
  recipient: z.string(),
  email: z.string(),
  phone: z.string(),
  orderCreatedAt: z.iso.datetime({ offset: true }),
  proofStatus: z.enum(["pending", "approved", "rejected"]).nullable(),
  proofUploadedAt: z.iso.datetime({ offset: true }).nullable(),
  paidAtDeclared: z.iso.datetime({ offset: true }).nullable(),
  declaredAmount: moneySchema.nullable(),
  rejections: z.number().int(),
  manualReference: z.string().nullable(),
  activityAt: z.iso.datetime({ offset: true }),
})
export type PaymentLedgerRow = z.infer<typeof paymentLedgerRowSchema>

export const paymentLedgerPageSchema = z.object({
  items: z.array(paymentLedgerRowSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
})
export type PaymentLedgerPage = z.infer<typeof paymentLedgerPageSchema>

export const shipOrderSchema = z.object({
  carrier: z.string().min(1).max(80),
  trackingNumber: z.string().min(1).max(120),
  trackingUrl: emptyToUndefined(z.url().optional()),
})

export const adminNoteSchema = z.object({
  adminNote: z.string().max(2000),
})

// ── Inventory ───────────────────────────────────────────────────────

export const inventoryAdjustSchema = z.object({
  variantId: uuidSchema,
  mode: z.enum(["quota", "stock"]),
  delta: z
    .number()
    .int()
    .refine((n) => n !== 0, "delta cannot be zero"),
  reason: z.enum(["restock", "adjust", "return", "damage"]),
  note: emptyToUndefined(z.string().max(500).optional()),
})
export type InventoryAdjust = z.infer<typeof inventoryAdjustSchema>

export const movementListQuerySchema = z.object({
  variantId: uuidSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
})

// ── Media ───────────────────────────────────────────────────────────

export const mediaPresignRequestSchema = z.object({
  filename: z.string().min(1).max(200),
  mime: z.enum(["image/jpeg", "image/png", "image/webp", "image/avif", "image/svg+xml"]),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(15 * 1024 * 1024),
})

export const mediaConfirmSchema = z.object({
  key: z.string().min(1),
  filename: z.string().min(1).max(200),
  mime: z.string().min(1).max(100),
  sizeBytes: z.number().int().positive(),
  width: z.number().int().positive().nullable().default(null),
  height: z.number().int().positive().nullable().default(null),
  alt: nullableText(300),
})

export const mediaUpdateSchema = z.object({
  alt: z.string().max(300),
})

// ── Stats ───────────────────────────────────────────────────────────

export const adminStatsSchema = z.object({
  todayOrders: z.number().int(),
  revenueThisDrop: moneySchema,
  proofsPending: z.number().int(),
  claimedPerSize: z.array(
    z.object({
      productName: z.string(),
      size: z.string(),
      claimed: z.number().int(),
      quota: z.number().int().nullable(),
    }),
  ),
  moq: z.object({
    minQuantity: z.number().int().nullable(),
    totalClaimed: z.number().int(),
  }),
  recentActivity: z.array(
    z.object({
      at: z.iso.datetime({ offset: true }),
      label: z.string(),
    }),
  ),
})
export type AdminStats = z.infer<typeof adminStatsSchema>
