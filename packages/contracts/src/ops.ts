import { z } from "zod"
import { checkoutFieldsSchema, MAX_UNITS_PER_ORDER } from "./checkout"
import { emptyToUndefined, moneySchema, uuidSchema } from "./common"
import { orderStatusSchema } from "./orders"

// ── Refunds ─────────────────────────────────────────────────────────

export const refundCreateSchema = z.object({
  amountMinor: z.number().int().positive(),
  reason: z.string().min(3).max(500),
  transferRef: emptyToUndefined(z.string().max(120).optional()),
  /** Also move the order to `refunded` and return its units to stock. */
  closeOrder: z.boolean().default(false),
})
export type RefundCreate = z.infer<typeof refundCreateSchema>

export const refundViewSchema = z.object({
  id: uuidSchema,
  amount: moneySchema,
  reason: z.string(),
  transferRef: z.string().nullable(),
  restocked: z.boolean(),
  closesOrder: z.boolean(),
  createdAt: z.iso.datetime({ offset: true }),
})
export type RefundView = z.infer<typeof refundViewSchema>

// ── Notifications ───────────────────────────────────────────────────

export const notificationViewSchema = z.object({
  id: uuidSchema,
  channel: z.enum(["email", "line"]),
  template: z.string(),
  recipient: z.string(),
  subject: z.string().nullable(),
  status: z.enum(["sent", "failed", "skipped"]),
  error: z.string().nullable(),
  resendOf: uuidSchema.nullable(),
  createdAt: z.iso.datetime({ offset: true }),
})
export type NotificationView = z.infer<typeof notificationViewSchema>

// ── Staff ───────────────────────────────────────────────────────────

export const staffRoleSchema = z.enum(["owner", "admin"])

export const staffCreateSchema = z.object({
  email: z.email().max(254),
  name: z.string().min(1).max(120),
  /** Long enough to matter; the owner hands it over out of band. */
  password: z.string().min(12).max(200),
  role: staffRoleSchema.default("admin"),
})
export type StaffCreate = z.infer<typeof staffCreateSchema>

export const staffRoleUpdateSchema = z.object({ role: staffRoleSchema })
export const staffPasswordSchema = z.object({ password: z.string().min(12).max(200) })

export const staffRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: staffRoleSchema,
  twoFactorEnabled: z.boolean(),
  sessions: z.number().int(),
  lastSeenAt: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
})
export type StaffRow = z.infer<typeof staffRowSchema>

// ── Shipping profile ────────────────────────────────────────────────

/**
 * How postage is priced, shop-wide.
 *
 * `null` for a tier list means "per product" — the flat `products.shipping_minor`
 * that has always applied. Weight tiers use `variants.weight_grams`, which was
 * captured on every variant from day one and never read until now.
 */
export const shippingTierSchema = z.object({
  /** Orders up to and including this many grams… */
  uptoGrams: z.number().int().positive(),
  /** …ship for this much. */
  priceMinor: z.number().int().min(0),
})

export const shippingProfileSchema = z.object({
  /** Subtotal at or above which shipping is free. Null = never. */
  freeOverMinor: z.number().int().positive().nullable().default(null),
  /** Ascending by weight. Empty = fall back to the per-product flat rate. */
  weightTiers: z.array(shippingTierSchema).max(10).default([]),
  /** Charged when the parcel outweighs the last tier. */
  overweightMinor: z.number().int().min(0).nullable().default(null),
})
export type ShippingProfile = z.infer<typeof shippingProfileSchema>

export const DEFAULT_SHIPPING_PROFILE: ShippingProfile = {
  freeOverMinor: null,
  weightTiers: [],
  overweightMinor: null,
}

// ── Draft orders (admin-created) ────────────────────────────────────

/**
 * An order the owner keys in for someone who bought over LINE or in person.
 * Same shape as a storefront checkout minus the bot check; the customer gets
 * the same pay link and the same slip flow.
 */
export const adminCreateOrderSchema = checkoutFieldsSchema
  .omit({ turnstileToken: true })
  .extend({
    /** Skip the payment window entirely — the money was already handed over. */
    markPaid: z.boolean().default(false),
    adminNote: emptyToUndefined(z.string().max(2000).optional()),
  })
  // The units cap, applied here as it is to the storefront shape.
  .refine((v) => v.items.reduce((acc, i) => acc + i.qty, 0) <= MAX_UNITS_PER_ORDER, {
    message: `At most ${MAX_UNITS_PER_ORDER} units per order`,
    path: ["items"],
  })
export type AdminCreateOrder = z.infer<typeof adminCreateOrderSchema>

// ── Bulk ────────────────────────────────────────────────────────────

export const bulkTransitionSchema = z.object({
  ids: z.array(uuidSchema).min(1).max(100),
  to: orderStatusSchema,
})

export const bulkResultSchema = z.object({
  done: z.number().int(),
  failed: z.array(z.object({ id: uuidSchema, error: z.string() })),
})
export type BulkResult = z.infer<typeof bulkResultSchema>

// ── Inventory import ────────────────────────────────────────────────

export const inventoryImportRowSchema = z.object({
  sku: z.string().min(1).max(60),
  quota: z.number().int().min(0).nullable().optional(),
  stock: z.number().int().min(0).optional(),
  priceMinor: z.number().int().positive().nullable().optional(),
})

export const inventoryImportSchema = z.object({
  rows: z.array(inventoryImportRowSchema).min(1).max(500),
})
export type InventoryImport = z.infer<typeof inventoryImportSchema>
