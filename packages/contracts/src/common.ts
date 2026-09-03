import { z } from "zod"

/** Wire shape of core's Money — integer minor units, never a bare number. */
export const moneySchema = z.object({
  amountMinor: z.number().int(),
  currency: z.string().length(3),
})
export type MoneyDto = z.infer<typeof moneySchema>

export const uuidSchema = z.uuid()
export const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "lowercase letters, digits and hyphens only")

/** Thai mobile/landline numbers as customers type them: 0 + 8–9 digits. */
export const thaiPhoneSchema = z
  .string()
  .transform((s) => s.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^0\d{8,9}$/, "Thai phone number, e.g. 0812345678"))

export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
})
export type PageQuery = z.infer<typeof pageQuerySchema>

export const paginatedSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
  })

/** "" from env files or form inputs becomes undefined so .optional() applies. */
export const emptyToUndefined = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === "" ? undefined : v), schema)

/**
 * A facet: one query key repeated, `?size=S&size=M`. A single occurrence
 * arrives as a bare string and several as an array — Hono's query validator
 * normalises to that union, and so does Next's searchParams — so both shapes
 * are accepted and both come out as a list.
 *
 * Unknown values are DROPPED, never rejected. zValidator answers a parse
 * failure with a bare 400 that never reaches the app's error handler, and the
 * storefront turns any non-2xx into a failed render: a bookmarked link naming
 * a facet value we have since retired has to show the shop, not an error page.
 * The cap is there because the key can be repeated as many times as someone
 * cares to type it.
 */
export const multiValue = <T extends string>(keep: (value: string) => value is T, limit = 20) =>
  z
    .union([z.string(), z.array(z.string())])
    .transform((v) => (Array.isArray(v) ? v : [v]))
    .transform((values) =>
      values
        .map((s) => s.trim())
        .filter(keep)
        .slice(0, limit),
    )
    .optional()
