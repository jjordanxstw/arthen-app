import { z } from "zod"
import { emptyToUndefined, uuidSchema } from "./common"

export const waitlistRequestSchema = z.object({
  email: z.email().max(254),
  lineId: emptyToUndefined(z.string().max(100).optional()),
  productId: uuidSchema.optional(),
  interestedSize: emptyToUndefined(z.string().max(10).optional()),
  heightCm: z.number().int().min(80).max(250).optional(),
  weightKg: z.number().int().min(25).max(250).optional(),
  source: emptyToUndefined(z.string().max(60).optional()),
})
export type WaitlistRequest = z.infer<typeof waitlistRequestSchema>
