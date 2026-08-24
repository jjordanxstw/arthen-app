import type { SiteView } from "@arthen/contracts"
import { cache } from "react"
import { copy } from "@/copy"
import { fetchSite } from "./api"

const FALLBACK_SITE: SiteView = {
  brandName: copy.brandFallback,
  tagline: null,
  announcement: { active: false, items: [] },
  contact: { email: null, phone: null, address: null },
  socialLinks: {},
  seo: { title: null, description: null, ogImageKey: null },
  shippingNote: null,
  dbdBadge: null,
  nav: [
    { label: "Shop", href: "/collections/all" },
    { label: "Collections", href: "/collections" },
    { label: "About", href: "/pages/about" },
    { label: "Order Tracking", href: "/order" },
  ],
}

/**
 * Site chrome data, deduped per request. Falls back to a minimal shell if the
 * API is unreachable so the storefront never white-screens.
 */
export const getSite = cache(async (): Promise<SiteView> => {
  try {
    return await fetchSite()
  } catch (error) {
    console.error("site fetch failed — rendering fallback chrome", error)
    return FALLBACK_SITE
  }
})
