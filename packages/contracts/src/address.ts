import { z } from "zod"
import { emptyToUndefined, thaiPhoneSchema } from "./common"

/** Thai postal format. Stored as-is in orders.shipping_address (jsonb). */
export const thaiAddressSchema = z.object({
  recipient: z.string().min(1).max(120),
  phone: thaiPhoneSchema,
  line1: z.string().min(1).max(200),
  line2: emptyToUndefined(z.string().max(200).optional()),
  subdistrict: z.string().min(1).max(120),
  district: z.string().min(1).max(120),
  province: z.string().min(1).max(120),
  postalCode: z.string().regex(/^\d{5}$/, "5-digit postal code"),
})
export type ThaiAddress = z.infer<typeof thaiAddressSchema>
