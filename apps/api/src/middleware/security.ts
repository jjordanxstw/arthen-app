import type { MiddlewareHandler } from "hono"

const HEADERS = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  // sandbox: anything opened straight from the API, such as a customer's slip PDF,
  // gets an opaque origin and so cannot act as api.arthencloth.com.
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "X-Frame-Options": "DENY",
} as const

/**
 * Security headers on every response (API serves JSON only). The finally is
 * load-bearing: a thrown AppError propagates past next() to app.onError, and
 * c.header() set here still merges into the response it builds — without it,
 * every 4xx/5xx would ship bare.
 */
export const securityHeaders: MiddlewareHandler = async (c, next) => {
  try {
    await next()
  } finally {
    for (const [name, value] of Object.entries(HEADERS)) c.header(name, value)
  }
}
