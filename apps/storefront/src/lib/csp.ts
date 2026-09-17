/**
 * Content-Security-Policy for every HTML response, built per request so each
 * inline script Next emits can carry a nonce instead of the page allowing
 * 'unsafe-inline' wholesale. The middleware mints the nonce, hands it to Next
 * through the request headers (Next reads it from the CSP header there and
 * stamps its own hydration scripts with it), and sets the same policy on the
 * response.
 *
 * Kept free of Node imports: this runs in the edge middleware bundle.
 */

const apiOrigin = new URL(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787").origin
const cdnOrigin = process.env.NEXT_PUBLIC_CDN_BASE_URL
  ? new URL(process.env.NEXT_PUBLIC_CDN_BASE_URL).origin
  : null
const isDev = process.env.NODE_ENV !== "production"

export function buildCsp(nonce: string): string {
  return [
    "default-src 'self'",
    // challenges.cloudflare.com is Turnstile; static.cloudflareinsights.com is
    // the Web Analytics beacon Cloudflare injects at the edge — a host entry,
    // because that tag never carries our nonce. Dev needs eval for React
    // Refresh. No 'strict-dynamic': it would discard the host list.
    `script-src 'self' 'nonce-${nonce}'${isDev ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com https://static.cloudflareinsights.com`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${cdnOrigin ? ` ${cdnOrigin}` : ""}`,
    // Slip uploads presign against the R2 S3 endpoint and PUT to it straight
    // from the browser (PayView), so the bucket host has to be reachable.
    `connect-src 'self' ${apiOrigin} https://*.r2.cloudflarestorage.com https://challenges.cloudflare.com https://cloudflareinsights.com${isDev ? " ws:" : ""}`,
    "font-src 'self'",
    "frame-src https://challenges.cloudflare.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ")
}

/** 128 random bits, base64 — what the CSP spec asks of a nonce. */
export function mintNonce(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  let binary = ""
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary)
}
