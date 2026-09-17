import { z } from "zod"
import { emptyToUndefined } from "./common"

/**
 * Email signup.
 *
 * This was `waitlistRequestSchema`, which also asked for a size, a LINE id, a
 * height and a weight — for a `/waitlist` page that no longer exists. The only
 * caller left is the subscribe box on the cover, and it sends an address.
 */
export const subscribeRequestSchema = z.object({
  email: z.email().max(254),
  /** Which surface they signed up from — "cover", "footer", "checkout". */
  source: emptyToUndefined(z.string().max(60).optional()),
})
export type SubscribeRequest = z.infer<typeof subscribeRequestSchema>

export const SUBSCRIBER_STATUSES = ["subscribed", "unsubscribed"] as const
export const subscriberStatusSchema = z.enum(SUBSCRIBER_STATUSES)
export type SubscriberStatus = z.infer<typeof subscriberStatusSchema>

export const subscriberListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  status: subscriberStatusSchema.optional(),
  source: z.string().max(60).optional(),
  q: z.string().max(254).optional(),
})
export type SubscriberListQuery = z.infer<typeof subscriberListQuerySchema>

export const subscriberRowSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  status: subscriberStatusSchema,
  source: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
})
export type SubscriberRow = z.infer<typeof subscriberRowSchema>

/** What the Subscribers screen draws above the table. */
export const subscriberStatsSchema = z.object({
  total: z.number().int(),
  subscribed: z.number().int(),
  bySource: z.array(z.object({ source: z.string(), count: z.number().int() })),
  daily: z.array(z.object({ day: z.string(), count: z.number().int() })),
})
export type SubscriberStats = z.infer<typeof subscriberStatsSchema>
