import { AppError } from "@arthen/core"
import type { Context, MiddlewareHandler } from "hono"

interface WindowRecord {
  hits: number[]
}

export interface RateLimitOptions {
  scope: string
  limit: number
  windowSeconds: number
  /**
   * What the window is counted against. Defaults to the client IP, which is
   * right for browser-originated calls. Routes the storefront fetches
   * server-side all arrive from the Worker's egress address, so a per-IP
   * window there would pool every customer into one bucket — those key on
   * the resource being probed instead (the email, the order number).
   * Return undefined to fall back to the IP.
   */
  key?: (c: Context) => string | undefined
}

export function clientIp(c: Context): string {
  return (
    c.req.header("cf-connecting-ip") ??
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
    "local"
  )
}

/**
 * Sliding-window limiter on Workers KV. KV is eventually consistent, so this
 * is abuse protection, not a precise quota — exactly what checkout and login
 * need. Fails open if KV is unreachable (an outage must not block checkout).
 */
export function rateLimit(
  kv: (c: Context) => KVNamespace,
  options: RateLimitOptions,
): MiddlewareHandler {
  return async (c, next) => {
    const key = `rl:${options.scope}:${options.key?.(c) ?? clientIp(c)}`
    const now = Date.now()
    const windowMs = options.windowSeconds * 1000
    try {
      const record = (await kv(c).get<WindowRecord>(key, "json")) ?? { hits: [] }
      const recent = record.hits.filter((t) => now - t < windowMs)
      if (recent.length >= options.limit) {
        const retryAfter = Math.ceil((windowMs - (now - (recent[0] ?? now))) / 1000)
        c.header("Retry-After", String(Math.max(retryAfter, 1)))
        throw new AppError("RATE_LIMITED", "Too many attempts — wait a few minutes and try again")
      }
      recent.push(now)
      await kv(c).put(key, JSON.stringify({ hits: recent }), {
        expirationTtl: Math.max(options.windowSeconds, 60),
      })
    } catch (error) {
      if (error instanceof AppError) throw error
      console.warn(`rate-limit ${options.scope}: KV unavailable, failing open`, error)
    }
    await next()
  }
}
