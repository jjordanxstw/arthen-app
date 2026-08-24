import type { MetadataRoute } from "next"
import { fetchCollections, fetchProducts } from "@/lib/api"
import { SITE_URL } from "@/lib/env"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, collections] = await Promise.all([
    fetchProducts({ page: 1 }).catch(() => ({ items: [] })),
    fetchCollections().catch(() => ({ items: [] })),
  ])
  return [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/collections/all`, changeFrequency: "daily", priority: 0.9 },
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
    { url: `${SITE_URL}/pages/about`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/waitlist`, changeFrequency: "monthly", priority: 0.4 },
  ]
}
