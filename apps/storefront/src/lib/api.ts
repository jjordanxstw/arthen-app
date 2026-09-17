import type {
  AvailabilityView,
  CollectionView,
  FaqItemView,
  OrderView,
  PageView,
  PaymentView,
  ProductCard,
  ProductDetail,
  ProductFacets,
  ReviewView,
  SiteView,
} from "@arthen/contracts"
import { cache } from "react"
import { API_URL } from "./env"

/**
 * How long each kind of read may be served from the incremental cache.
 *
 * Every fetch here used to be `no-store`, so one crawler sweep of the catalog
 * cost hundreds of Postgres statements and the Neon compute never suspended.
 * These windows bound that: a page is rebuilt at most once per window no
 * matter how much traffic arrives, and an admin edit shows up when it lapses.
 *
 * Anything a customer must see the instant it changes — live stock, an order,
 * a payment window — stays uncached below.
 */
const REVALIDATE = {
  /** Brand chrome. Changes a few times a year. */
  site: 300,
  /** Prices, names, sold-out state. Short enough that a drop edit lands fast. */
  catalog: 60,
  /** Markdown policy pages. */
  page: 600,
} as const

/** `false` opts a read out of the cache entirely. */
type Revalidate = number | false

/**
 * Server-side fetchers (RSC).
 */
async function get<T>(path: string, revalidate: Revalidate = false): Promise<T> {
  const init: RequestInit = revalidate === false ? { cache: "no-store" } : { next: { revalidate } }
  const res = await fetch(`${API_URL}${path}`, init)
  if (!res.ok) {
    if (res.status === 404) throw new NotFoundError(path)
    throw new Error(`API ${path} failed: ${res.status}`)
  }
  return res.json() as Promise<T>
}

export class NotFoundError extends Error {
  constructor(path: string) {
    super(`Not found: ${path}`)
    this.name = "NotFoundError"
  }
}

async function getOrNull<T>(path: string, revalidate: Revalidate = false): Promise<T | null> {
  try {
    return await get<T>(path, revalidate)
  } catch (error) {
    if (error instanceof NotFoundError) return null
    throw error
  }
}

export const fetchSite = (): Promise<SiteView> => get("/v1/site", REVALIDATE.site)

export interface ProductList {
  items: ProductCard[]
  total: number
  page: number
  pageSize: number
  /** How many products each unticked filter box would bring in. Every other
   *  caller here ignores it; the shop bar is the one that prints it. */
  facets: ProductFacets
}

export const fetchProducts = (params: {
  collection?: string
  q?: string
  availability?: string | string[]
  size?: string | string[]
  featured?: string
  sort?: string
  page?: number
}): Promise<ProductList> => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue
    // A facet is the same key repeated. set() would collapse it to whichever
    // value happened to be last.
    if (Array.isArray(value)) {
      for (const one of value) if (one !== "") search.append(key, one)
    } else {
      search.set(key, String(value))
    }
  }
  const qs = search.toString()
  return get(`/v1/catalog/products${qs ? `?${qs}` : ""}`, REVALIDATE.catalog)
}

/**
 * Deduped per request: `generateMetadata` and the page body both ask for the
 * same product, and without `cache()` that was two round trips — and two sets
 * of Postgres statements — for every product view.
 */
export const fetchProduct = cache(
  (slug: string): Promise<ProductDetail | null> =>
    getOrNull(`/v1/catalog/products/${slug}`, REVALIDATE.catalog),
)

export const fetchCollections = (): Promise<{ items: CollectionView[] }> =>
  get("/v1/catalog/collections", REVALIDATE.catalog)

export const fetchCollection = cache(
  (slug: string): Promise<CollectionView | null> =>
    getOrNull(`/v1/catalog/collections/${slug}`, REVALIDATE.catalog),
)

/** Live stock. Never cached — a sold-out size must read as sold out at once. */
export const fetchAvailability = (variantId: string): Promise<AvailabilityView | null> =>
  getOrNull(`/v1/catalog/variants/${variantId}/availability`)

export const fetchPage = cache(
  (slug: string): Promise<PageView | null> => getOrNull(`/v1/pages/${slug}`, REVALIDATE.page),
)

/** Published page slugs, for the sitemap. */
export const fetchPages = (): Promise<{ items: { slug: string; updatedAt: string }[] }> =>
  get("/v1/pages", REVALIDATE.page)

export const fetchProductReviews = (
  productId: string,
): Promise<{ summary: { average: number; count: number }; items: ReviewView[] }> =>
  get(`/v1/reviews?productId=${encodeURIComponent(productId)}`, REVALIDATE.catalog)

export const fetchFaq = (): Promise<{ items: FaqItemView[] }> => get("/v1/faq", REVALIDATE.page)

export const fetchPaymentView = (
  orderNumber: string,
  access: { token?: string; email?: string },
): Promise<PaymentView | null> => {
  const params = new URLSearchParams()
  if (access.token) params.set("token", access.token)
  if (access.email) params.set("email", access.email)
  return getOrNull(`/v1/checkout/${orderNumber}/payment?${params}`)
}

export const fetchOrder = (number: string, email: string): Promise<OrderView | null> =>
  getOrNull(
    `/v1/orders/lookup?number=${encodeURIComponent(number)}&email=${encodeURIComponent(email)}`,
  )
