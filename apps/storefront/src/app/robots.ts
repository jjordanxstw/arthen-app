import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/env"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // /search is thin and infinitely many; /holding is the closed-shop
        // screen, which should never be a result.
        disallow: ["/pay/", "/order/", "/checkout", "/cart", "/search", "/holding"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
