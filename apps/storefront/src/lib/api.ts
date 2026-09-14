import type {
  AvailabilityView,
  CollectionView,
  FaqItemView,
  HomeView,
  OrderView,
  PageView,
  PaymentView,
  ProductCard,
  ProductDetail,
  ProductFacets,
  SiteView,
} from "@arthen/contracts"
import { API_URL } from "./env"

/**
 * Server-side fetchers (RSC). Everything is no-store: admin edits go live on
 * the next request, and pages render at the edge next to the API.
 */
async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store" })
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

async function getOrNull<T>(path: string): Promise<T | null> {
  try {
    return await get<T>(path)
  } catch (error) {
    if (error instanceof NotFoundError) return null
    throw error
  }
}

export const fetchSite = (): Promise<SiteView> => get("/v1/site")
export const fetchHome = (): Promise<HomeView> => get("/v1/home")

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
  return get(`/v1/catalog/products${qs ? `?${qs}` : ""}`)
}

export const fetchProduct = (slug: string): Promise<ProductDetail | null> =>
  getOrNull(`/v1/catalog/products/${slug}`)

export const fetchCollections = (): Promise<{ items: CollectionView[] }> =>
  get("/v1/catalog/collections")

export const fetchCollection = (slug: string): Promise<CollectionView | null> =>
  getOrNull(`/v1/catalog/collections/${slug}`)

export const fetchAvailability = (variantId: string): Promise<AvailabilityView | null> =>
  getOrNull(`/v1/catalog/variants/${variantId}/availability`)

export const fetchPage = (slug: string): Promise<PageView | null> => getOrNull(`/v1/pages/${slug}`)

export const fetchFaq = (): Promise<{ items: FaqItemView[] }> => get("/v1/faq")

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
