import { DEFAULT_COVER, DEFAULT_LISTING_VIEWS, type SiteView } from "@arthen/contracts"
import { unstable_rethrow } from "next/navigation"
import { connection } from "next/server"
import { cache } from "react"
import { copy } from "@/copy"
import { fetchSite } from "./api"
import { readHolding } from "./holding"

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
  cover: DEFAULT_COVER,
}

/**
 * Site chrome data, deduped per request. Falls back to a minimal shell if the
 * API is unreachable so the storefront never white-screens.
 *
 * Every route reaches this, directly or through the root layout's metadata,
 * so the `connection()` here is what keeps the whole storefront rendered per
 * request. That used to fall out of `cache: "no-store"`; now that the reads
 * carry revalidate windows, Next would otherwise try to prerender at build
 * time — against an API that is not running yet — and bake the fallback
 * chrome into the deployed HTML. Rendering stays dynamic; the savings come
 * from the fetch data cache, which is what actually spares Postgres.
 */
export const getSite = cache(async (): Promise<SiteView> => {
  await connection()

  // A shut shop must not cost a query. The root layout's metadata reaches this
  // on every request, including the holding page itself, so without this the
  // brand name alone would wake Postgres for each crawler — and each wake
  // holds the Neon compute up for another five minutes. KV already carries
  // everything the holding page shows.
  const holding = await readHolding()
  if (holding?.active) {
    return {
      ...FALLBACK_SITE,
      brandName: holding.brandName,
      socialLinks: holding.socialLinks,
    }
  }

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
