import { z } from "zod"
import { emptyToUndefined, moneySchema, uuidSchema } from "./common"

/**
 * Promo codes.
 *
 * Codes are matched case-insensitively — the API upper-cases whatever the
 * shopper types — so the shape below accepts either and the database stores one.
 */
export const DISCOUNT_KINDS = ["percentage", "fixed", "free_shipping"] as const
export const discountKindSchema = z.enum(DISCOUNT_KINDS)
export type DiscountKind = z.infer<typeof discountKindSchema>

/** Letters, digits and dashes: typed off a phone screen, read off a story. */
export const discountCodeSchema = z
  .string()
  .min(3)
  .max(40)
  .regex(/^[A-Za-z0-9][A-Za-z0-9-]*$/, "letters, digits and dashes only")

export const discountUpsertSchema = z
  .object({
    code: discountCodeSchema,
    kind: discountKindSchema,
    /** Percent (1–100) for `percentage`; minor units for `fixed`; unused otherwise. */
    value: z.number().int().min(0).default(0),
    minSubtotalMinor: z.number().int().min(0).default(0),
    maxRedemptions: z.number().int().positive().nullable().default(null),
    maxPerCustomer: z.number().int().positive().nullable().default(null),
    startsAt: z.iso.datetime({ offset: true }).nullable().default(null),
    endsAt: z.iso.datetime({ offset: true }).nullable().default(null),
    isActive: z.boolean().default(true),
    note: emptyToUndefined(z.string().max(300).optional()).nullable().default(null),
  })
  .refine((v) => v.kind !== "percentage" || (v.value > 0 && v.value <= 100), {
    message: "A percentage must be between 1 and 100",
    path: ["value"],
  })
  .refine((v) => v.kind !== "fixed" || v.value > 0, {
    message: "A fixed discount needs an amount",
    path: ["value"],
  })
  .refine((v) => !v.startsAt || !v.endsAt || v.startsAt < v.endsAt, {
    message: "The end date must come after the start",
    path: ["endsAt"],
  })
export type DiscountUpsert = z.infer<typeof discountUpsertSchema>

export const discountRowSchema = z.object({
  id: uuidSchema,
  code: z.string(),
  kind: discountKindSchema,
  value: z.number().int(),
  minSubtotalMinor: z.number().int(),
  maxRedemptions: z.number().int().nullable(),
  maxPerCustomer: z.number().int().nullable(),
  redemptions: z.number().int(),
  startsAt: z.iso.datetime({ offset: true }).nullable(),
  endsAt: z.iso.datetime({ offset: true }).nullable(),
  isActive: z.boolean(),
  note: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  /** Total taken off orders by this code, across every redemption. */
  saved: moneySchema.optional(),
})
export type DiscountRow = z.infer<typeof discountRowSchema>

/** What the storefront asks when a shopper types a code into the cart. */
export const discountQuoteRequestSchema = z.object({
  code: discountCodeSchema,
  items: z.array(z.object({ variantId: uuidSchema, qty: z.number().int().positive() })).min(1),
})
export type DiscountQuoteRequest = z.infer<typeof discountQuoteRequestSchema>

export const discountQuoteResponseSchema = z.object({
  code: z.string(),
  discount: moneySchema,
  subtotal: moneySchema,
  shipping: moneySchema,
  total: moneySchema,
  freeShipping: z.boolean(),
})
export type DiscountQuoteResponse = z.infer<typeof discountQuoteResponseSchema>
