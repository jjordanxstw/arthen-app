import type { MetadataRoute } from "next"
import { connection } from "next/server"
import { fetchCollections, fetchPages, fetchProducts } from "@/lib/api"
import { SITE_URL } from "@/lib/env"

/**
 * Every URL worth crawling.
 *
 * `/search`, `/cart`, `/checkout`, `/order` and `/pay` are deliberately absent
 * — they are either thin, infinite, or private, and robots.txt says so too.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // All three reads swallow their errors, so a build-time prerender would
  // quietly ship a sitemap listing nothing. Generate it per request instead;
  // the fetch cache still means a crawler sweep costs one round trip a minute.
  await connection()
  const [products, collections, pages] = await Promise.all([
    fetchProducts({ page: 1 }).catch(() => ({ items: [] })),
    fetchCollections().catch(() => ({ items: [] })),
    fetchPages().catch(() => ({ items: [] })),
  ])

  return [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/collections/all`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/lookbook`, changeFrequency: "weekly", priority: 0.7 },
    ...products.items.map((product) => ({
      url: `${SITE_URL}/products/${product.slug}`,
      changeFrequency: "daily" as const,
      priority: 0.9,
    })),
    ...collections.items.map((collection) => ({
      url: `${SITE_URL}/collections/${collection.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    // Every published page, not just /about — the policies are linked from the
    // footer of every page and were missing from here entirely.
    ...pages.items.map((page) => ({
      url: `${SITE_URL}/pages/${page.slug}`,
      lastModified: page.updatedAt ? new Date(page.updatedAt) : undefined,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
  ]
}
