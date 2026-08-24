import { ERROR_CODES } from "@arthen/core"
import { z } from "zod"

/** Every non-2xx response uses exactly this envelope. */
export const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    message: z.string(),
    details: z.unknown().optional(),
  }),
})
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>

export const healthSchema = z.object({
  ok: z.boolean(),
  db: z.enum(["connected", "error"]),
})
export type HealthDto = z.infer<typeof healthSchema>
