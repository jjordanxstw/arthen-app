import type { AdminStats } from "@arthen/contracts"
import { queryOptions } from "@tanstack/react-query"
import { api } from "@/lib/api"

/**
 * Query definitions shared by more than one screen, so the cache key and the
 * fetch live in one place. Screen-local queries stay in their screen.
 */

export const statsQuery = queryOptions({
  queryKey: ["stats"],
  queryFn: () => api.get<AdminStats>("/v1/admin/stats"),
  refetchInterval: 60_000,
})

export interface AdminProductRow {
  product: {
    id: string
    slug: string
    name: string
    status: "draft" | "active" | "archived"
    publishAt: string | null
    sellingMode: "preorder" | "stocked"
    priceMinor: number
    currency: string
    isFeatured: boolean
  }
  variants: { id: string; size: string; claimed: number; quota: number | null; stock: number }[]
  images: { r2Key: string; alt: string }[]
}

export const productsQuery = queryOptions({
  queryKey: ["admin-products"],
  queryFn: () => api.get<{ items: AdminProductRow[] }>("/v1/admin/products"),
})

export interface MediaRow {
  id: string
  r2Key: string
  filename: string
  mime: string
  width: number | null
  height: number | null
  alt: string | null
}

export const mediaListQuery = (q: string) =>
  queryOptions({
    queryKey: ["media", q],
    queryFn: () =>
      api.get<{ items: MediaRow[]; total: number }>(
        `/v1/admin/media?pageSize=60${q ? `&q=${encodeURIComponent(q)}` : ""}`,
      ),
  })
