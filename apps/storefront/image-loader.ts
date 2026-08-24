"use client"

/**
 * next/image loader. `src` is an R2 object key (e.g. "products/x/01.svg").
 * Production: Cloudflare Image Transformations on the CDN host.
 * Local dev (no CDN configured): committed files under /dev-media.
 */
export default function cloudflareImageLoader({
  src,
  width,
  quality,
}: {
  src: string
  width: number
  quality?: number
}): string {
  const cdn = process.env.NEXT_PUBLIC_CDN_BASE_URL
  const key = src.replace(/^\/+/, "")
  if (!cdn) return `/dev-media/${key}`
  const params = `width=${width},quality=${quality ?? 82},format=auto,fit=scale-down`
  return `${cdn.replace(/\/$/, "")}/cdn-cgi/image/${params}/${key}`
}
