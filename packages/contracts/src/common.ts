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
