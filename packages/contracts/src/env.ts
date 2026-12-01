import { z } from "zod"
import { emptyToUndefined } from "./common"

const optionalUrl = emptyToUndefined(z.url().optional())
const optionalString = emptyToUndefined(z.string().min(1).optional())

/**
 * API Worker environment. In development, safe placeholders keep `pnpm dev`
 * working from a fresh clone; in production every operational variable is
 * required and parse failure names the missing variable.
 * (DATABASE_URL is not here — the API reaches Postgres via Hyperdrive.)
 */
export const apiEnvSchema = z
  .object({
    ENVIRONMENT: z.enum(["development", "production"]).default("development"),
    BETTER_AUTH_SECRET: emptyToUndefined(z.string().min(16).optional()),
    BETTER_AUTH_URL: optionalUrl,
    PROMPTPAY_ID: emptyToUndefined(
      z
        .string()
        .regex(/^(0066\d{9}|\d{13})$/, '"0066" + 9 digits (mobile) or 13-digit national ID')
        .optional(),
    ),
    PROMPTPAY_ACCOUNT_NAME: optionalString,
    R2_ACCOUNT_ID: optionalString,
    R2_ACCESS_KEY_ID: optionalString,
    R2_SECRET_ACCESS_KEY: optionalString,
    R2_BUCKET: emptyToUndefined(z.string().min(1).optional()).default("brand-assets"),
    /** Slips and backups live here — a bucket that is never publicly served. */
    R2_PRIVATE_BUCKET: emptyToUndefined(z.string().min(1).optional()).default("brand-private"),
    CDN_BASE_URL: optionalUrl,
    LINE_CHANNEL_ACCESS_TOKEN: optionalString,
    LINE_CHANNEL_SECRET: optionalString,
    LINE_ADMIN_USER_ID: optionalString,
    RESEND_API_KEY: optionalString,
    RESEND_FROM: emptyToUndefined(z.email().optional()),
    SENTRY_DSN: optionalUrl,
    /** Cloudflare Turnstile — when set, checkout requires a passed challenge
     *  (anti-bot for inventory-hold abuse). Optional in dev, required in
     *  production so the control can never be silently off. */
    TURNSTILE_SECRET_KEY: optionalString,
    /** Cloudflare Web Analytics — visitors and pageviews for the admin's
     *  Analytics screen. Cookieless, free, and (the point) never touches the
     *  database. All three are optional: without them the traffic panels say
     *  so and every money figure still works. */
    CF_ACCOUNT_ID: optionalString,
    CF_ANALYTICS_TOKEN: optionalString,
    CF_ANALYTICS_SITE_TAG: optionalString,
    STOREFRONT_URL: emptyToUndefined(z.url().optional()).default("http://localhost:3000"),
    ADMIN_URL: emptyToUndefined(z.url().optional()).default("http://localhost:5173"),
    /** Storefront pay window: checkout → slip uploaded, and again after a
     *  rejected slip. When it runs out the QR stops working and the stock is
     *  released. */
    RESERVATION_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
    /** Pay window for orders keyed in from admin (LINE, in person). Those
     *  buyers get a link and may not open it straight away. */
    MANUAL_ORDER_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  })
  .check((ctx) => {
    if (ctx.value.ENVIRONMENT !== "production") return
    const requiredInProd = [
      "BETTER_AUTH_SECRET",
      "BETTER_AUTH_URL",
      "PROMPTPAY_ID",
      "PROMPTPAY_ACCOUNT_NAME",
      "R2_ACCOUNT_ID",
      "R2_ACCESS_KEY_ID",
      "R2_SECRET_ACCESS_KEY",
      "CDN_BASE_URL",
      "LINE_CHANNEL_ACCESS_TOKEN",
      "LINE_CHANNEL_SECRET",
      "LINE_ADMIN_USER_ID",
      "RESEND_API_KEY",
      "RESEND_FROM",
      "TURNSTILE_SECRET_KEY",
    ] as const
    for (const key of requiredInProd) {
      if (ctx.value[key] === undefined) {
        ctx.issues.push({
          code: "custom",
          message: `${key} is required in production (see .env.example for where it comes from)`,
          path: [key],
          input: ctx.value,
        })
      }
    }
  })
export type ApiEnv = z.output<typeof apiEnvSchema>

/** Development placeholders for the values that stay optional locally. */
export const DEV_FALLBACKS = {
  BETTER_AUTH_SECRET: "insecure-dev-secret-change-me-00000000",
  BETTER_AUTH_URL: "http://localhost:8787",
  PROMPTPAY_ID: "0066000000000",
  PROMPTPAY_ACCOUNT_NAME: "DEV ACCOUNT (NOT REAL)",
} as const

export const storefrontEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: emptyToUndefined(z.url().optional()).default("http://localhost:8787"),
  CDN_BASE_URL: optionalUrl,
  SENTRY_DSN: optionalUrl,
})
export type StorefrontEnv = z.output<typeof storefrontEnvSchema>

export const adminEnvSchema = z.object({
  VITE_API_URL: emptyToUndefined(z.url().optional()).default("http://localhost:8787"),
  VITE_SENTRY_DSN: optionalUrl,
})
export type AdminEnv = z.output<typeof adminEnvSchema>

/** Parse env at startup; on failure the error names every offending variable. */
export function parseEnv<T extends z.ZodType>(
  schema: T,
  source: Record<string, string | undefined>,
): z.output<T> {
  const result = schema.safeParse(source)
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  ${issue.path.join(".") || "(root)"}: ${issue.message}`,
    )
    throw new Error(`Invalid environment configuration:\n${lines.join("\n")}`)
  }
  return result.data as z.output<T>
}
