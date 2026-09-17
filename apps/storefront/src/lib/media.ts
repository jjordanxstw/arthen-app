/**
 * Public URL for an R2 object key.
 *
 * Mirrors `image-loader.ts`, which next/image uses. This exists for the places
 * that cannot go through the loader — Open Graph tags and JSON-LD, which are
 * absolute URLs in markup rather than `<img src>`.
 *
 * Both of those used to hardcode `/dev-media/<key>`, the local-dev fallback, so
 * in production every share card and every structured-data image pointed at a
 * path that does not exist on the CDN.
 */
import { SITE_URL } from "./env"

const CDN = process.env.NEXT_PUBLIC_CDN_BASE_URL

export function mediaUrl(key: string): string {
  const clean = key.replace(/^\/+/, "")
  // Local dev serves committed placeholder media from the storefront itself.
  if (!CDN) return `${SITE_URL}/dev-media/${clean}`
  return `${CDN.replace(/\/$/, "")}/${clean}`
}

/** A social card wants a fixed, cropped size rather than the original. */
export function ogImageUrl(key: string, width = 1200, height = 630): string {
  const clean = key.replace(/^\/+/, "")
  if (!CDN) return `${SITE_URL}/dev-media/${clean}`
  const params = `width=${width},height=${height},fit=cover,format=auto`
  return `${CDN.replace(/\/$/, "")}/cdn-cgi/image/${params}/${clean}`
}
