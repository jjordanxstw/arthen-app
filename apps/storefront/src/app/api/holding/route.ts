import { getCloudflareContext } from "@opennextjs/cloudflare"
import { API_URL } from "@/lib/env"
import {
  allowUnlockAttempt,
  HOLDING_COOKIE,
  HOLDING_COOKIE_MAX_AGE,
  type HoldingKv,
} from "@/lib/holding-shared"

/**
 * Trades the holding-page password for the preview cookie.
 *
 * The check itself lives in the API, which owns the hash and the rate limiter;
 * this route exists so the cookie is first-party to the storefront, the only
 * origin whose cookies the middleware can read.
 *
 * A plain form post rather than fetch: the storefront's CSP forbids inline
 * scripts, so the way in has to work before any JavaScript does.
 */
export async function POST(request: Request): Promise<Response> {
  const form = await request.formData()
  const password = String(form.get("password") ?? "")
  const failed = new URL("/holding?error=1", request.url)

  if (!password) return Response.redirect(failed, 303)

  // Per-visitor attempt cap. See allowUnlockAttempt for why it lives here.
  try {
    const { env } = await getCloudflareContext({ async: true })
    const kv = (env as unknown as { KV?: HoldingKv }).KV
    const ip = request.headers.get("cf-connecting-ip") ?? "unknown"
    if (kv && !(await allowUnlockAttempt(kv, ip))) {
      return Response.redirect(new URL("/holding?error=limit", request.url), 303)
    }
  } catch (error) {
    console.error("holding unlock: rate limit check failed, allowing", error)
  }

  // A correct password answers with the current preview token, which is
  // what the cookie carries and what the middleware compares against KV.
  let token: string | null = null
  try {
    const res = await fetch(`${API_URL}/v1/holding/unlock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
      cache: "no-store",
    })
    if (res.ok) token = ((await res.json()) as { token?: string }).token ?? null
  } catch (error) {
    console.error("holding unlock: API unreachable", error)
  }

  if (!token) return Response.redirect(failed, 303)

  const home = new URL("/", request.url)
  const cookie = [
    `${HOLDING_COOKIE}=${token}`,
    "Path=/",
    `Max-Age=${HOLDING_COOKIE_MAX_AGE}`,
    "HttpOnly",
    "SameSite=Lax",
    home.protocol === "https:" ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ")

  return new Response(null, {
    status: 303,
    headers: { Location: home.toString(), "Set-Cookie": cookie, "Cache-Control": "no-store" },
  })
}
