import type { MaintenanceView } from "@arthen/contracts"
import { getCloudflareContext } from "@opennextjs/cloudflare"
import { type NextRequest, NextResponse } from "next/server"
import { buildCsp, mintNonce } from "@/lib/csp"
import {
  HOLDING_CACHE_TTL_SECONDS,
  HOLDING_COOKIE,
  HOLDING_KEY,
  type HoldingKv,
  shouldGate,
} from "@/lib/holding-shared"

/**
 * The shop's front door.
 *
 * When maintenance is on, every route rewrites to /holding and nothing else is
 * reachable. The flag is read from KV rather than the API precisely because a
 * shut shop should cost nothing: a crawler sweeping a closed site never wakes
 * Postgres, which is what makes this the cheapest state the site can be in.
 *
 * The decision itself lives in `shouldGate` so it can be tested without Next.
 *
 * Next 16 deprecates this file in favour of `proxy.ts` and prints a warning on
 * every `next dev`. Do not take the codemod: `proxy.ts` is pinned to the
 * Node.js runtime unconditionally (`isProxyFile` in Next's build), and
 * @opennextjs/cloudflare 1.20 refuses to bundle Node middleware — "Node.js
 * middleware is not currently supported". `middleware.ts` compiles to the edge
 * runtime, which is the only one that deploys. Revisit when OpenNext supports
 * Node middleware.
 */
async function readHolding(): Promise<MaintenanceView | null> {
  const { env } = await getCloudflareContext({ async: true })
  const kv = (env as unknown as { KV?: HoldingKv }).KV
  if (!kv) return null
  const raw = await kv.get(HOLDING_KEY, { cacheTtl: HOLDING_CACHE_TTL_SECONDS })
  return raw ? (JSON.parse(raw) as MaintenanceView) : null
}

/** The cookie must carry the current token; presence alone no longer counts. */
const hasValidPreview = (cookie: string | undefined, holding: MaintenanceView | null): boolean =>
  Boolean(cookie && holding && cookie === holding.previewToken)

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Both the apex and www are bound to this Worker, so without this every page
  // exists at two addresses and Google picks which one to rank. 308 rather
  // than 302: the move is permanent and the method must survive it.
  const host = request.headers.get("host")
  if (host?.startsWith("www.")) {
    const url = new URL(request.url)
    url.host = host.slice(4)
    return NextResponse.redirect(url, 308)
  }

  // One nonce per response. Next reads it back out of the CSP *request*
  // header and stamps its own inline scripts; our JSON-LD tags read x-nonce.
  const nonce = mintNonce()
  const csp = buildCsp(nonce)
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("x-nonce", nonce)
  requestHeaders.set("Content-Security-Policy", csp)

  let holding: MaintenanceView | null = null
  try {
    holding = await readHolding()
  } catch (error) {
    // Left null, which `shouldGate` fails open on.
    console.error("holding: KV unreadable, serving the shop", error)
  }

  const gate = shouldGate({
    pathname,
    holding,
    hasPreviewCookie: hasValidPreview(request.cookies.get(HOLDING_COOKIE)?.value, holding),
  })
  if (!gate || !holding) {
    const response = NextResponse.next({ request: { headers: requestHeaders } })
    response.headers.set("Content-Security-Policy", csp)
    return response
  }

  // A rewrite, not a redirect: the address bar keeps the URL the visitor asked
  // for, so the status below describes that URL rather than a new one.
  const response = NextResponse.rewrite(new URL("/holding", request.url), {
    status: holding.statusCode,
    request: { headers: requestHeaders },
  })
  response.headers.set("Content-Security-Policy", csp)
  if (holding.statusCode === 503) {
    // Tells Google this is temporary — it keeps the URLs it has already
    // indexed instead of dropping them. Do not leave it on for months.
    response.headers.set("Retry-After", "86400")
  }
  response.headers.set("X-Robots-Tag", "noindex")
  response.headers.set("Cache-Control", "no-store")
  return response
}

export const config = {
  // Everything except Next's own build output. The allowlist in `shouldGate`
  // still runs, so this is only a cheap first filter.
  matcher: ["/((?!_next/static|_next/image).*)"],
}
