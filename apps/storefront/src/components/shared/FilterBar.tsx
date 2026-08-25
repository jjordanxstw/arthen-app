"use client"

import { Select } from "@arthen/ui"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { copy } from "@/copy"

const SIZES = ["S", "M", "L", "XL", "XXL"]

/**
 * Availability / size / sort filters, read from and written to searchParams
 * (spec §11.3) — works identically with one product or fifty.
 */
export function FilterBar() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString())
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete("page")
    router.replace(`${pathname}${next.size > 0 ? `?${next}` : ""}`, { scroll: false })
  }

  const hasFilters = params.has("availability") || params.has("size") || params.has("sort")

  return (
    <form className="sf-filterbar" data-hook="filter-bar" onSubmit={(e) => e.preventDefault()}>
      <div className="sf-filter">
        <label className="sf-filter-label" htmlFor="filter-availability">
          {copy.collections.filter.availability}
        </label>
        <Select
          id="filter-availability"
          value={params.get("availability") ?? ""}
          onChange={(event) => set("availability", event.target.value)}
        >
          <option value="">{copy.collections.filter.availabilityAll}</option>
          <option value="in_stock">{copy.collections.filter.availabilityInStock}</option>
        </Select>
      </div>

      <div className="sf-filter">
        <label className="sf-filter-label" htmlFor="filter-size">
          {copy.collections.filter.size}
        </label>
        <Select
          id="filter-size"
          value={params.get("size") ?? ""}
          onChange={(event) => set("size", event.target.value)}
        >
          <option value="">{copy.collections.filter.sizeAll}</option>
          {SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </Select>
      </div>

      <div className="sf-filter">
        <label className="sf-filter-label" htmlFor="filter-sort">
          {copy.collections.filter.sort}
        </label>
        <Select
          id="filter-sort"
          value={params.get("sort") ?? "featured"}
          onChange={(event) => set("sort", event.target.value)}
        >
          <option value="featured">{copy.collections.filter.sortFeatured}</option>
          <option value="newest">{copy.collections.filter.sortNewest}</option>
          <option value="price_asc">{copy.collections.filter.sortPriceAsc}</option>
          <option value="price_desc">{copy.collections.filter.sortPriceDesc}</option>
        </Select>
      </div>

      {hasFilters ? (
        <button type="button" className="sf-text-link" onClick={() => router.replace(pathname)}>
          {copy.collections.filter.clear}
        </button>
      ) : null}
    </form>
  )
}
