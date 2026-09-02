import { DEFAULT_LISTING_VIEWS, type SiteView } from "@arthen/contracts"
import { unstable_rethrow } from "next/navigation"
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
    { label: "About", href: "/pages/about" },
    { label: "Order Tracking", href: "/order" },
  ],
  listingViews: DEFAULT_LISTING_VIEWS,
}

/**
 * Site chrome data, deduped per request. Falls back to a minimal shell if the
 * API is unreachable so the storefront never white-screens.
 */
export const getSite = cache(async (): Promise<SiteView> => {
  try {
    return await fetchSite()
  } catch (error) {
    // At build time Next throws through this fetch to mark the route dynamic.
    // That is control flow, not an outage — hand it back instead of logging
    // a fake "fetch failed" for every page.
    unstable_rethrow(error)
    console.error("site fetch failed — rendering fallback chrome", error)
    return FALLBACK_SITE
  }
})
