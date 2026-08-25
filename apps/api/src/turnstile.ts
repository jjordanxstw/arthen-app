import { AppError } from "@arthen/core"
import type { Config } from "./env"

/**
 * Cloudflare Turnstile check on checkout. Entirely optional: with no
 * TURNSTILE_SECRET_KEY configured this is a no-op, so local dev and shops
 * that opt out are unaffected. When configured, checkout requires a passed
 * challenge — the storefront renders the widget when its matching
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY is set (SETUP.md §14).
 */
export async function verifyTurnstile(
  config: Config,
  token: string | undefined,
  remoteIp: string,
): Promise<void> {
  if (!config.TURNSTILE_SECRET_KEY) return
  if (!token) {
    throw new AppError("FORBIDDEN", "Verification required — reload the page and try again")
  }
  const form = new URLSearchParams({
    secret: config.TURNSTILE_SECRET_KEY,
    response: token,
    remoteip: remoteIp,
  })
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form,
  })
  const result = (await res.json().catch(() => null)) as { success?: boolean } | null
  if (!result?.success) {
    throw new AppError("FORBIDDEN", "Verification failed — reload the page and try again")
  }
}
