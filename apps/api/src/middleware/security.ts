import type { MiddlewareHandler } from "hono"

/** Security headers on every response (API serves JSON only). */
export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next()
  c.res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload")
  c.res.headers.set("X-Content-Type-Options", "nosniff")
  c.res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin")
  c.res.headers.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
  c.res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
  c.res.headers.set("X-Frame-Options", "DENY")
}
