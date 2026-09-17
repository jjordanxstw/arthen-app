/**
 * Constants shared by the middleware, the holding page and the unlock route.
 *
 * Kept free of any server-only import: `middleware.ts` runs in its own bundle,
 * so anything it pulls in is paid for on every single request to the site.
 */

/** Mirrored from Postgres by the API on every save (apps/api/src/holding.ts). */
export const HOLDING_KEY = "holding:v1"

/** A minute of staleness on a flag the owner toggles by hand is invisible. */
export const HOLDING_CACHE_TTL_SECONDS = 60

/**
 * Carries the preview token from the KV mirror. A bare cookie no longer
 * counts, and changing the password (which rotates the token) ends every
 * open preview at once.
 */
export const HOLDING_COOKIE = "arthen_preview"

/** Long enough to survive a week of building, short enough to lapse. */
export const HOLDING_COOKIE_MAX_AGE = 7 * 24 * 60 * 60

/**
 * The only bit of KV this app touches.
 *
 * Declared here rather than pulling in `@cloudflare/workers-types`: those
 * redefine `Request`/`Response`/`Headers` globally, which collides with the
 * DOM lib the storefront compiles against.
 */
export interface HoldingKv {
  get(key: string, options?: { cacheTtl?: number }): Promise<string | null>
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
}

/**
 * Password attempts allowed per visitor per window, counted here rather
 * than at the API. The API only ever sees the Worker's egress address for
 * these calls, so a limit there would pool every visitor into one bucket —
 * ten wrong guesses by anyone would lock the whole shop's preview for ten
 * minutes. Counting per real client IP in the storefront's own KV keeps the
 * limit where the identity is.
 */
export const UNLOCK_LIMIT = 10
export const UNLOCK_WINDOW_SECONDS = 600

/** True when this visitor may try again; records the attempt either way. */
export async function allowUnlockAttempt(kv: HoldingKv, ip: string): Promise<boolean> {
  const key = `rl:unlock:${ip}`
  const now = Date.now()
  try {
    const raw = await kv.get(key)
    const hits = (raw ? (JSON.parse(raw) as number[]) : []).filter(
      (t) => now - t < UNLOCK_WINDOW_SECONDS * 1000,
    )
    if (hits.length >= UNLOCK_LIMIT) return false
    hits.push(now)
    await kv.put(key, JSON.stringify(hits), { expirationTtl: UNLOCK_WINDOW_SECONDS })
    return true
  } catch {
    // KV down: fail open here; the API still caps direct callers.
    return true
  }
}

// ── The gating policy ───────────────────────────────────────────────

/** Never gated: the holding page itself, its form, and crawler plumbing. */
const ALWAYS_OPEN = ["/holding", "/api/holding", "/robots.txt", "/.well-known", "/_next"]

/**
 * Static files are never gated either.
 *
 * Matching on the extension rather than listing `/logos`, `/fonts`, `/textures`
 * and friends: the holding page serves the brand mark from `/logos`, and a
 * missed directory shows up as a broken image on the one page anyone can see.
 * No route can collide — slugs are `[a-z0-9-]` only (`slugSchema`), so a dot
 * in the last segment always means a file.
 *
 * `.xml` is deliberately absent: /sitemap.xml is generated, not static, and
 * serving it would query the catalogue — waking Postgres for a crawler that
 * would only find 503s behind every URL it listed. /robots.txt is above.
 */
const STATIC_FILE = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|css|js|map|json)$/i

/** Opened only when the owner ticks "let existing customers pay" — and the
 * review link from a delivery email belongs with them. */
const ORDER_PATHS = ["/order", "/pay", "/review"]

const isUnder = (pathname: string, prefixes: string[]): boolean =>
  prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))

export interface GateInput {
  pathname: string
  /** null when KV is empty or unreadable — see `shouldGate`. */
  holding: { active: boolean; allowOrders: boolean } | null
  hasPreviewCookie: boolean
}

/**
 * Whether this request should see the holding page instead of the shop.
 *
 * Pure so the policy can be tested without Next or KV; `proxy.ts` supplies the
 * inputs and turns a `true` into the rewrite. A null `holding` means "we could
 * not tell", and fails **open**: a KV outage that took the whole shop down
 * would be a worse failure than briefly serving a site meant to be hidden, and
 * the key does not exist at all until the first admin save.
 */
export function shouldGate({ pathname, holding, hasPreviewCookie }: GateInput): boolean {
  if (isUnder(pathname, ALWAYS_OPEN) || STATIC_FILE.test(pathname)) return false
  if (!holding?.active) return false
  if (holding.allowOrders && isUnder(pathname, ORDER_PATHS)) return false
  return !hasPreviewCookie
}
